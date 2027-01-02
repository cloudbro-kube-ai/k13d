#!/bin/sh
# k13d installer — https://cloudbro-kube-ai.github.io/
# Usage:
#   curl -fsSL https://cloudbro-kube-ai.github.io/install.sh | sh
#
# Optional environment variables:
#   K13D_VERSION     Release tag to install (e.g. v1.1.0). Default: latest
#   K13D_INSTALL_DIR Installation directory. Default: /usr/local/bin or ~/.local/bin
#   K13D_WITH_TRIVY  Set to 1 to install the Trivy-bundled archive

set -eu

REPO="cloudbro-kube-ai/k13d"
BIN_NAME="k13d"

info() {
  printf '%s\n' "==> $*"
}

warn() {
  printf '%s\n' "warning: $*" >&2
}

die() {
  printf '%s\n' "error: $*" >&2
  exit 1
}

need_cmd() {
  command -v "$1" >/dev/null 2>&1 || die "required command not found: $1"
}

detect_os() {
  os=$(uname -s 2>/dev/null | tr '[:upper:]' '[:lower:]')
  case "$os" in
    darwin) printf 'darwin' ;;
    linux)  printf 'linux' ;;
    *)
      die "unsupported OS: $os (download manually from https://github.com/$REPO/releases)"
      ;;
  esac
}

detect_arch() {
  arch=$(uname -m 2>/dev/null)
  case "$arch" in
    x86_64|amd64)  printf 'amd64' ;;
    arm64|aarch64) printf 'arm64' ;;
    *)
      die "unsupported architecture: $arch (download manually from https://github.com/$REPO/releases)"
      ;;
  esac
}

resolve_version() {
  if [ -n "${K13D_VERSION:-}" ]; then
    case "$K13D_VERSION" in
      v*) printf '%s' "$K13D_VERSION" ;;
      *)  printf 'v%s' "$K13D_VERSION" ;;
    esac
    return
  fi

  # Follow the /releases/latest redirect first to avoid unauthenticated API rate limits.
  latest_url=$(curl -fsSLI -o /dev/null -w '%{url_effective}' "https://github.com/$REPO/releases/latest" 2>/dev/null || true)
  tag=$(printf '%s' "$latest_url" | sed -n 's|.*/tag/\([^/?#]*\).*|\1|p')

  if [ -z "$tag" ]; then
    tag=$(curl -fsSL "https://api.github.com/repos/$REPO/releases/latest" \
      | sed -n 's/.*"tag_name"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' \
      | head -n 1)
  fi

  [ -n "$tag" ] || die "failed to determine latest k13d release version"
  printf '%s' "$tag"
}

verify_checksum() {
  archive_path="$1"
  checksums_path="$2"
  archive_name="$3"

  expected=$(awk -v f="$archive_name" '$2 == f || $2 == "*"f { print $1; exit }' "$checksums_path")
  if [ -z "$expected" ]; then
    warn "checksum entry for $archive_name not found in checksums.txt; skipping verification"
    return 0
  fi

  if command -v sha256sum >/dev/null 2>&1; then
    actual=$(sha256sum "$archive_path" | awk '{ print $1 }')
  elif command -v shasum >/dev/null 2>&1; then
    actual=$(shasum -a 256 "$archive_path" | awk '{ print $1 }')
  else
    warn "neither sha256sum nor shasum found; skipping checksum verification"
    return 0
  fi

  [ "$actual" = "$expected" ] || die "checksum mismatch for $archive_name (expected $expected, got $actual)"
  info "SHA256 checksum verified"
}

pick_install_dir() {
  if [ -n "${K13D_INSTALL_DIR:-}" ]; then
    printf '%s' "$K13D_INSTALL_DIR"
    return
  fi
  if [ -d /usr/local/bin ] && [ -w /usr/local/bin ]; then
    printf '/usr/local/bin'
  elif [ "$(id -u)" -eq 0 ]; then
    printf '/usr/local/bin'
  elif command -v sudo >/dev/null 2>&1 && [ -t 0 ]; then
    printf '/usr/local/bin'
  else
    printf '%s/.local/bin' "$HOME"
  fi
}

main() {
  need_cmd curl
  need_cmd tar

  os=$(detect_os)
  arch=$(detect_arch)
  version=$(resolve_version)

  prefix="k13d"
  if [ "${K13D_WITH_TRIVY:-0}" = "1" ]; then
    prefix="k13d-with-trivy"
  fi

  archive="${prefix}_${version}_${os}_${arch}.tar.gz"
  base_url="https://github.com/$REPO/releases/download/$version"

  tmpdir=$(mktemp -d 2>/dev/null || mktemp -d -t k13d-install)
  trap 'rm -rf "$tmpdir"' EXIT INT TERM

  info "Downloading $archive ($version)"
  curl -fsSL "$base_url/$archive" -o "$tmpdir/$archive" \
    || die "failed to download $base_url/$archive"

  if curl -fsSL "$base_url/checksums.txt" -o "$tmpdir/checksums.txt" 2>/dev/null; then
    verify_checksum "$tmpdir/$archive" "$tmpdir/checksums.txt" "$archive"
  else
    warn "could not download checksums.txt; skipping verification"
  fi

  info "Extracting $archive"
  tar -xzf "$tmpdir/$archive" -C "$tmpdir"

  bin_path=$(find "$tmpdir" -type f -name "$BIN_NAME" | head -n 1)
  [ -n "$bin_path" ] || die "binary '$BIN_NAME' not found in archive $archive"
  chmod +x "$bin_path"

  install_dir=$(pick_install_dir)
  target="$install_dir/$BIN_NAME"

  if [ -d "$install_dir" ] && [ -w "$install_dir" ]; then
    cp "$bin_path" "$target"
  elif mkdir -p "$install_dir" 2>/dev/null && [ -w "$install_dir" ]; then
    cp "$bin_path" "$target"
  elif command -v sudo >/dev/null 2>&1; then
    info "Installing to $target (using sudo)"
    sudo mkdir -p "$install_dir"
    sudo cp "$bin_path" "$target"
    sudo chmod 755 "$target"
  else
    die "cannot write to $install_dir; re-run with K13D_INSTALL_DIR=\$HOME/.local/bin"
  fi

  if [ "$os" = "darwin" ] && command -v xattr >/dev/null 2>&1; then
    xattr -d com.apple.quarantine "$target" 2>/dev/null || true
  fi

  info "Installed k13d $version to $target"

  case ":${PATH:-}:" in
    *":$install_dir:"*) ;;
    *)
      warn "$install_dir is not in your PATH"
      printf '  Add this to your shell profile:\n    export PATH="%s:$PATH"\n' "$install_dir"
      ;;
  esac

  printf '\nRun k13d:\n'
  printf '  %s                         # TUI mode\n' "$BIN_NAME"
  printf '  %s --web --auth-mode local # Web UI (http://localhost:8080)\n' "$BIN_NAME"
}

main "$@"
