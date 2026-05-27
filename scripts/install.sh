#!/usr/bin/env bash
# Intent Compiler — 一键安装到 Codex Skills 目录
# 用法: bash scripts/install.sh [codex-skills-path]
set -euo pipefail

RED="\033[31m"; GREEN="\033[32m"; YELLOW="\033[33m"; BOLD="\033[1m"; OFF="\033[0m"
SKILL_NAME="intent-compiler"
PROJECT_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
REQUIRED_CMDS=("npm" "node")

error_exit() { echo -e "${RED}✗ $1${OFF}" >&2; exit 1; }
info()       { echo -e "${GREEN}ℹ $1${OFF}"; }
warn()       { echo -e "${YELLOW}⚠ $1${OFF}"; }
success()    { echo -e "${GREEN}${BOLD}✓ $1${OFF}"; }

check_env() {
  for cmd in "${REQUIRED_CMDS[@]}"; do
    if ! command -v "$cmd" &> /dev/null; then
      error_exit "缺少依赖：未检测到 $cmd。请先安装 Node.js (https://nodejs.org)"
    fi
  done
  local node_ver
  node_ver="$(node --version 2>/dev/null | sed 's/^v//' | cut -d. -f1)"
  if [ "${node_ver:-0}" -lt 18 ]; then
    warn "Node.js 版本 $node_ver < 18，建议升级到 v18+"
  fi
  # 检查项目依赖
  if [ ! -d "$PROJECT_ROOT/node_modules" ]; then
    warn "未检测到依赖包，正在自动安装..."
    cd "$PROJECT_ROOT" && npm install || error_exit "依赖安装失败，请手动运行 npm install"
  fi
}

resolve_target() {
  local skills_dir="$1"
  # 标准化路径，移除尾斜杠，避免拼接出 //
  skills_dir="${skills_dir%/}"
  if [ -n "$skills_dir" ]; then
    echo "$skills_dir/$SKILL_NAME"
  else
    local detected=""
    for d in "$HOME/.codex/skills" "$HOME/.config/codex/skills" "$HOME/.codex" "/opt/codex/skills"; do
      if [ -d "$d" ]; then detected="$d"; break; fi
    done
    if [ -z "$detected" ]; then
      detected="$HOME/.codex/skills"
      warn "未检测到 Codex 目录，将自动创建：$detected"
    fi
    echo "$detected/$SKILL_NAME"
  fi
}

clear
echo "═══════════════════════════════════════"
echo "  Intent Compiler → Codex Skills 安装"
echo "═══════════════════════════════════════"

info "检测运行环境..."
check_env
success "Node.js $(node --version) + npm $(npm --version)"

TARGET="$(resolve_target "${1:-}")"
# 终极安全防护：禁止删除空路径
if [ -z "$TARGET" ]; then
  error_exit "安装路径异常，终止执行"
fi

info "安装目标：$TARGET"

if [ -d "$TARGET" ]; then
  warn "目标目录已存在，安装会覆盖现有文件"
  read -r -p "是否继续？(y/N) " REPLY
  if [[ ! "$REPLY" =~ ^[Yy]$ ]]; then
    error_exit "安装已取消"
  fi
  info "清理旧版本..."
  rm -rf "$TARGET" || error_exit "旧目录删除失败，请检查权限：$TARGET"
fi

info "创建目标目录..."
mkdir -p "$TARGET" || error_exit "目录创建失败：$TARGET — 请检查父目录权限（如 /opt/codex 需要 sudo）"

info "构建项目..."
cd "$PROJECT_ROOT" || error_exit "项目目录不存在"
npm run build || error_exit "构建失败。请运行 'npm run build' 手动排查。常见原因：TS编译错误、依赖缺失"

info "安装技能文件..."
mkdir -p "$TARGET/dist"
cp -R "$PROJECT_ROOT/dist"/. "$TARGET/dist/" || error_exit "文件复制失败：$TARGET"
cp "$PROJECT_ROOT/skill.json" "$TARGET/" || error_exit "skill.json 复制失败"

info "校验安装文件..."
[ -f "$TARGET/skill.json"            ] || error_exit "安装失败：skill.json 丢失"
[ -f "$TARGET/dist/skill-entry.js"   ] || error_exit "安装失败：技能入口文件丢失"
[ -f "$TARGET/dist/codex-bridge.js"  ] || error_exit "安装失败：codex-bridge.js 丢失"

success "安装成功！"
echo ""
echo -e "  技能路径：${BOLD}$TARGET${OFF}"
echo "  重启 Codex 即可自动加载"
echo "  日志标识：[Intent Compiler] Skills 已就绪"