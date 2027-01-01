const { test, expect } = require('@playwright/test');

const username = process.env.K13D_E2E_USERNAME;
const password = process.env.K13D_E2E_PASSWORD;
const expectedProvider = process.env.K13D_E2E_EXPECT_PROVIDER || 'upstage';
const expectedModel = process.env.K13D_E2E_EXPECT_MODEL || 'test-model';

async function login(page) {
  await page.goto('/');
  await expect(page.locator('#login-page')).toBeVisible();
  await expect.poll(async () => page.evaluate(() => window.__AUTH_MODE__)).toBe('local');

  const loginResp = await page.request.post('/api/auth/login', {
    data: { username, password }
  });
  expect(loginResp.ok()).toBeTruthy();
  const loginData = await loginResp.json();
  // Force English for this session: the default config language is Korean,
  // and this spec uses text-based locators (tab names, button labels).
  const langResp = await page.request.put('/api/settings', {
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${loginData.token}` },
    data: { language: 'en' }
  });
  expect(langResp.ok()).toBeTruthy();
  await page.evaluate((token) => {
    localStorage.setItem('k13d_token', token);
  }, loginData.token);
  await page.reload();

  await expect(page.locator('.top-bar')).toBeVisible();
  await expect(page.locator('#user-badge')).toHaveText(/admin/i);
  await expect(page.locator('#panel-title')).toHaveText(/Pods/i);
  // Mockup shell: sidebar is the mockup nav (홈 active on boot) and the
  // resource menu groups live in #resource-subnav, hidden on home.
  await expect(page.locator('.nav-item[data-view="dashboard"]')).toBeVisible();
  await expect(page.locator('.nav-item[data-view="dashboard"]')).toHaveClass(/active/);
  await expect(page.locator('#resource-subnav')).toBeHidden();
}

async function openCustomView(page, resource, containerSelector, functionName) {
  const container = page.locator(containerSelector);

  // Open Resources first, then pick the target view from the "더보기" dropdown
  // (or fall back to the direct global helper).
  await page.locator('.nav-item[data-view="resources"]').click();
  await expect(page.locator('#res-tabs-bar')).toBeVisible();
  if (resource === 'topology') {
    await page.locator('.nav-item[data-view="topology"]').click();
  } else {
    const subnavItem = page.locator(`#resource-subnav .menu-item[data-resource="${resource}"]`);
    if (await subnavItem.count()) {
      await page.evaluate((res) => {
        const el = document.querySelector(`#resource-subnav .menu-item[data-resource="${res}"]`);
        if (el) el.click();
      }, resource);
    }
  }

  try {
    await expect(container).toBeVisible({ timeout: 3000 });
    return;
  } catch (error) {
    await page.evaluate((name) => {
      const fn = window[name];
      if (typeof fn === 'function') {
        fn();
      }
    }, functionName);
    await expect(container).toBeVisible();
  }
}

async function fetchResourceCount(page, resource) {
  return await page.evaluate(async (nextResource) => {
    const resp = await fetchWithAuth(`/api/k8s/${nextResource}`);
    if (!resp.ok) {
      return -1;
    }
    const data = await resp.json();
    return Array.isArray(data.items) ? data.items.length : 0;
  }, resource);
}

test('local auth browser journey covers main web workflows', async ({ page }) => {
  await login(page);

  // The app boots into the Overview (홈) view; open 리소스 in the mockup
  // sidebar to see the 3-tab + "더보기" bar, table, and inline context panel.
  await page.locator('.nav-item[data-view="resources"]').click();
  await expect(page.locator('#res-tabs-bar')).toBeVisible();
  await expect(page.locator('.nav-item[data-view="resources"]')).toHaveClass(/active/);
  await page.locator('#res-tabs-bar [data-res-tab="pods"]').click();
  await expect(page.locator('#main-panel')).toBeVisible();
  await expect(page.locator('#resource-context-panel')).toBeVisible();

  await expect(page.locator('#namespace-select option')).not.toHaveCount(0);
  await page.fill('#filter-input', 'zzz-no-match');
  await expect(page.locator('#filter-input')).toHaveValue('zzz-no-match');
  await page.fill('#filter-input', '');

  const deploymentsTab = page.locator('#res-tabs-bar [data-res-tab="deployments"]');
  await expect(deploymentsTab).toBeVisible();
  await deploymentsTab.click();
  await expect(page.locator('#panel-title')).toHaveText(/Deployments/i);
  const deploymentCount = await fetchResourceCount(page, 'deployments');
  if (deploymentCount > 0) {
    await expect
      .poll(async () => await page.locator('#table-body tr[data-index]').count(), { timeout: 20000 })
      .toBeGreaterThan(0);
    await expect(page.locator('#table-body tr[data-spacer]')).toHaveCount(0);
  } else if (deploymentCount === 0) {
    await expect(page.locator('#table-body')).toContainText(/No deployments found/i);
  } else {
    console.log('[local-auth] deployments API unavailable, skipping deployment table assertions');
  }

  const initialRowTexts = await page.locator('#table-body tr').evaluateAll((rows) =>
    rows.map((row) => row.textContent.trim()).filter(Boolean)
  );
  expect(initialRowTexts.some((text) => text === '+')).toBeFalsy();

  await page.evaluate((value) => {
    document.getElementById('filter-input').value = value;
    currentFilter = value.toLowerCase();
    applyFilterAndSort();
  }, 'zzz-no-match-deployments');
  await expect(page.locator('#table-body')).toContainText(/No deployments found/i);
  await expect(page.locator('#table-body .add-context-btn')).toHaveCount(0);
  await page.evaluate(() => {
    document.getElementById('filter-input').value = '';
    currentFilter = '';
    applyFilterAndSort();
  });

  const deploymentWithPods = await page.evaluate(async () => {
    const depResp = await fetchWithAuth('/api/k8s/deployments');
    if (!depResp.ok) {
      return null;
    }
    const depData = await depResp.json();
    for (const item of depData.items || []) {
      if (!item.selector || item.selector === '*') continue;
      const podsResp = await fetchWithAuth(`/api/k8s/pods?namespace=${encodeURIComponent(item.namespace || '')}&labelSelector=${encodeURIComponent(item.selector)}`);
      const podsData = await podsResp.json();
      if ((podsData.items || []).length > 0) {
        return {
          name: item.name,
          namespace: item.namespace || '',
          selector: item.selector,
          podCount: podsData.items.length
        };
      }
    }
    return null;
  });
  if (!deploymentWithPods) {
    console.log('[local-auth] no deployment with related pods available, skipping deployment detail drilldown');
  }

  if (deploymentWithPods) {
    await page.evaluate((value) => {
      document.getElementById('filter-input').value = value;
      currentFilter = value.toLowerCase();
      applyFilterAndSort();
    }, deploymentWithPods.name);

    await page.evaluate((deployment) => {
      currentResource = 'deployments';
      showResourceDetail(deployment);
    }, deploymentWithPods);
    await expect(page.locator('#detail-modal')).toBeVisible();

    await page.locator('#detail-pods-tab').click();
    await expect(page.locator('#detail-pods')).toContainText(`Selector: ${deploymentWithPods.selector}`);
    await expect(page.locator('#detail-pods tbody tr')).toHaveCount(deploymentWithPods.podCount);

    await page.locator('#detail-modal .detail-tab').getByText('Events', { exact: true }).click();
    await expect(page.locator('#detail-events')).not.toContainText(/Error loading events/i);
    await page.locator('#detail-modal .modal-close').click();
    await expect(page.locator('#detail-modal')).toBeHidden();
  }
  await page.evaluate(() => {
    document.getElementById('filter-input').value = '';
    currentFilter = '';
    applyFilterAndSort();
  });

  // 홈 in the mockup sidebar opens the Overview and hides the subnav.
  await page.locator('.nav-item[data-view="dashboard"]').click();
  await expect(page.locator('#overview-container')).toBeVisible();
  await expect(page.locator('#resource-subnav')).toBeHidden();

  // Applications is behind the experimental visualization flag (#154); enable it first.
  await page.evaluate(() => {
    const prefs = JSON.parse(localStorage.getItem('k13d_experimental_features') || '{}');
    if (!prefs.visualization && window.toggleExperimentalFeature) {
      window.toggleExperimentalFeature('visualization');
    }
  });
  await openCustomView(page, 'applications', '#applications-container', 'showApplicationsView');

  await openCustomView(page, 'topology', '#topology-container', 'showTopology');

  await page.evaluate(() => {
    showTimelineView();
  });
  await expect(page.locator('#timeline-container')).toBeVisible();
  await expect(page.locator('#timeline-body')).not.toContainText(/Failed:/i);

  // Reports is behind the experimental flag (#154); enable it. It lives in
  // the resource subnav, visible here after the timeline custom view.
  await page.evaluate(() => {
    const prefs = JSON.parse(localStorage.getItem('k13d_experimental_features') || '{}');
    if (!prefs.reports && window.toggleExperimentalFeature) {
      window.toggleExperimentalFeature('reports');
    }
  });
  await page.evaluate(() => {
    const el = document.querySelector('#resource-subnav .menu-item[data-experimental="reports"]');
    if (el) el.click();
  });
  await expect(page.locator('#reports-modal')).toBeVisible();
  await page.getByRole('button', { name: 'Preview Report' }).click();
  await expect(page.locator('#report-status')).toContainText(/Generating report preview/i);
  await page.getByRole('button', { name: 'Close reports' }).click();
  await expect(page.locator('#reports-modal')).toBeHidden();

  // 설정 in the mockup sidebar (시스템) opens the full-screen settings view.
  await page.locator('.nav-item[data-view="settings"]').click();
  await expect(page.locator('#settings-modal')).toBeVisible();
  await expect(page.locator('#settings-provider-grid .provider.selected')).toHaveAttribute('data-provider', expectedProvider);
  await expect.poll(async () => page.locator('#setting-llm-model').inputValue()).not.toBe('');
  await page.locator('#settings-provider-grid .provider[data-provider="ollama"]').click();
  await page.fill('#setting-llm-model', 'gpt-oss:20b');
  await page.evaluate(() => window.updateLLMToolSupportWarning && window.updateLLMToolSupportWarning());
  await expect(page.locator('#llm-tool-support-warning')).toContainText(/tools\/function calling/i);

  await page.evaluate(() => {
    const drawer = document.getElementById('settings-advanced-drawer');
    if (drawer) drawer.open = true;
  });
  await page.locator('#settings-admin').scrollIntoViewIfNeeded();
  await expect(page.locator('#settings-admin')).toBeVisible();

  await page.locator('#settings-about').scrollIntoViewIfNeeded();
  await expect(page.locator('#settings-about')).toBeVisible();
  await page.locator('.nav-item[data-view="dashboard"]').click();
  await expect(page.locator('#settings-modal')).toBeHidden();

  const aiPanel = page.locator('#ai-panel');
  if (!(await aiPanel.isVisible())) {
    await page.locator('#ai-header-toggle-btn').click();
  }
  await expect(aiPanel).toBeVisible();

  const firstPrompt = `history first ${Date.now()}`;
  const secondPrompt = `history second ${Date.now()}`;

  await page.evaluate(({ firstPrompt, secondPrompt }) => {
    localStorage.setItem('k13d_query_history', JSON.stringify([firstPrompt, secondPrompt]));
  }, { firstPrompt, secondPrompt });
  await page.reload();
  await expect(page.locator('.top-bar')).toBeVisible();
  if (!(await aiPanel.isVisible())) {
    await page.locator('#ai-header-toggle-btn').click();
  }
  await expect(aiPanel).toBeVisible();

  const storedHistory = await page.evaluate(() => JSON.parse(localStorage.getItem('k13d_query_history') || '[]').slice(-2));
  expect(storedHistory).toEqual([firstPrompt, secondPrompt]);

  await page.fill('#ai-input', 'draft prompt');
  await page.keyboard.press('ArrowUp');
  await expect(page.locator('#ai-input')).toHaveValue(secondPrompt);
  await page.keyboard.press('ArrowUp');
  await expect(page.locator('#ai-input')).toHaveValue(firstPrompt);
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('#ai-input')).toHaveValue(secondPrompt);
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('#ai-input')).toHaveValue('draft prompt');

  await page.getByRole('button', { name: /keyboard shortcuts/i }).click();
  await expect(page.locator('#shortcuts-modal')).toBeVisible();
  await page.getByRole('button', { name: 'Close shortcuts' }).click();
  await expect(page.locator('#shortcuts-modal')).toBeHidden();

  // 로그아웃 lives in the sidebar operator row.
  await page.locator('#logout-btn').click();
  await expect(page.locator('#login-page')).toBeVisible();
});
