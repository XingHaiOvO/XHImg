import { useState, useEffect, useLayoutEffect, useRef } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {
  Routes,
  Route,
  NavLink,
  Link,
  Navigate,
  Outlet,
  useNavigate,
  useLocation,
} from 'react-router-dom';
import {
  Aperture,
  ArrowLeft,
  Check,
  ChevronDown,
  CircleAlert,
  Eye,
  EyeOff,
  KeyRound,
  LoaderCircle,
  LockKeyhole,
  UserRound,
  LogOut,
  Sun,
  Moon,
  Monitor,
  LayoutDashboard,
  Shuffle,
  FolderOpen,
  Settings,
  Trash2,
  Menu,
  ArrowUp,
  ArrowUpRight,
  Sparkles,
  ChevronUp,
  X,
} from 'lucide-react';
import { api, json, setCsrf, useData, useAction } from './api';
import { Button, Busy } from './components/ui';
import { Home, Gallery, Docs } from './Public';
import { Overview, Resources, Trash, FolderCreate } from './Resources';
import { ChevronRight, PanelLeft, Plus } from 'lucide-react';
import { FolderTree, folderRows, type FolderList } from './AdminFolders';
import { Services } from './Services';
import { SettingsPage } from './Settings';
import { Organization } from './Organization';
import { SiteIllustration, useSiteSettings } from './site-settings';
import { animateEntrance, useRouteEntrance } from './motion';
export function Brand() {
  const site = useSiteSettings();
  const title = site?.title ?? 'XHImg';
  const [logoFailed, setLogoFailed] = useState(false);
  useEffect(() => setLogoFailed(false), [site?.logoUrl]);
  return (
    <Link to="/" className="brand" aria-label={`${title} 首页`}>
      {site?.logoUrl && !logoFailed ? (
        <img className="brand-logo" src={site.logoUrl} alt="" onError={() => setLogoFailed(true)} />
      ) : (
        <span className="brand-icon">
          <Aperture size={23} />
        </span>
      )}
      <span className="brand-label">{title}</span>
      <span className="brand-dot">.</span>
    </Link>
  );
}
function navigateMenu(event: React.KeyboardEvent<HTMLElement>) {
  if (
    event.altKey ||
    event.metaKey ||
    event.ctrlKey ||
    !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)
  )
    return;
  const items = Array.from(
    event.currentTarget.querySelectorAll<HTMLElement>('a[href],button:enabled'),
  );
  const index = items.indexOf(document.activeElement as HTMLElement);
  if (index < 0) return;
  event.preventDefault();
  const next =
    event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? items.length - 1
        : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
  items[next].focus();
}

function Theme({ menu }: { menu?: { open: boolean; toggle: () => void } }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') ?? 'system');
  useEffect(() => {
    const media = matchMedia('(prefers-color-scheme: dark)');
    const update = () =>
      (document.documentElement.dataset.theme =
        theme === 'system' ? (media.matches ? 'dark' : 'light') : theme);
    update();
    media.addEventListener('change', update);
    localStorage.setItem('theme', theme);
    return () => media.removeEventListener('change', update);
  }, [theme]);
  if (menu) {
    const options = [
      { value: 'light', label: '浅色', icon: Sun },
      { value: 'dark', label: '深色', icon: Moon },
      { value: 'system', label: '跟随系统', icon: Monitor },
    ];
    const selected = options.find((o) => o.value === theme) ?? options[2];
    return (
      <>
        <button
          ref={trigger}
          className="icon theme-toggle"
          aria-label={`主题：${selected.label}`}
          aria-expanded={menu.open}
          aria-controls="themes"
          onClick={menu.toggle}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault();
              if (!menu.open) menu.toggle();
              else document.querySelector<HTMLElement>('#themes [aria-pressed="true"]')?.focus();
            }
          }}
        >
          <selected.icon key={theme} size={21} />
        </button>
        <div
          id="themes"
          hidden={!menu.open}
          role="group"
          aria-label="选择主题"
          onKeyDown={navigateMenu}
        >
          {options.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              aria-pressed={value === theme}
              onClick={() => {
                setTheme(value);
                menu.toggle();
                trigger.current?.focus({ preventScroll: true });
              }}
            >
              <Icon size={18} />
              {label}
              {value === theme && <Check size={15} aria-hidden="true" />}
            </button>
          ))}
        </div>
      </>
    );
  }
  return (
    <button
      className="icon-button"
      aria-label={`主题：${theme === 'system' ? '跟随系统' : theme === 'dark' ? '深色' : '浅色'}`}
      title="切换浅色、深色与跟随系统"
      onClick={() => setTheme(theme === 'system' ? 'light' : theme === 'light' ? 'dark' : 'system')}
    >
      {theme === 'system' ? (
        <Monitor size={18} />
      ) : theme === 'dark' ? (
        <Moon size={18} />
      ) : (
        <Sun size={18} />
      )}
    </button>
  );
}
function PublicShell() {
  const { pathname } = useLocation();
  const home = pathname === '/';
  const content = useRouteEntrance<HTMLDivElement>(pathname);
  const [menu, setMenu] = useState<'theme' | 'nav'>();
  const header = useRef<HTMLElement>(null);
  const nav = useRef<HTMLElement>(null);
  const previousLink = useRef<HTMLElement | null>(null);
  const [scrolled, setScrolled] = useState(false);

  function returnToTop() {
    header.current?.querySelector<HTMLElement>('.brand')?.focus({ preventScroll: true });
    window.scrollTo({
      top: 0,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }

  useLayoutEffect(() => {
    setMenu(undefined);
    window.scrollTo({ top: 0, behavior: 'instant' });
    const active = nav.current?.querySelector<HTMLElement>('.active');
    const previous = previousLink.current;
    if (active && previous && previous !== active && active.offsetWidth) {
      const distance =
        previous.offsetLeft - active.offsetLeft + (previous.offsetWidth - active.offsetWidth) / 2;
      animateEntrance(
        active,
        [{ translate: distance + 'px' }, { translate: '0px' }],
        310,
        0,
        '::after',
      );
    }
    previousLink.current = active ?? null;
  }, [pathname]);
  useEffect(() => {
    const scroll = () => setScrolled(window.scrollY > 12);
    scroll();
    window.addEventListener('scroll', scroll, { passive: true });
    return () => window.removeEventListener('scroll', scroll);
  }, []);
  useEffect(() => {
    if (!menu) return;
    const popup = menu === 'nav' ? nav.current : header.current?.querySelector('#themes');
    const trigger = header.current?.querySelector<HTMLElement>('[aria-expanded="true"]');
    popup
      ?.querySelector<HTMLElement>('.active, [aria-pressed="true"]')
      ?.focus({ preventScroll: true });
    const outside = (event: Event) => {
      const target = event.target as Node;
      if (!popup?.contains(target) && !trigger?.contains(target)) setMenu(undefined);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      trigger?.focus({ preventScroll: true });
      setMenu(undefined);
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [menu]);
  return (
    <div className="public-site">
      <header
        ref={header}
        className={`public-header${home ? ' home' : ''}${home && scrolled ? ' scrolled' : ''}`}
        onClick={(e) => {
          const link = (e.target as HTMLElement).closest('a');
          if (!link) return;
          setMenu(undefined);
          if (link.pathname === pathname) window.scrollTo(0, 0);
        }}
      >
        <div className="wrap mast">
          <Brand />
          <nav
            ref={nav}
            id="nav"
            className={menu === 'nav' ? 'visible' : ''}
            aria-label="网站导航"
            onKeyDown={menu === 'nav' ? navigateMenu : undefined}
          >
            <NavLink to="/" end>
              首页
            </NavLink>
            <NavLink to="/gallery">图库</NavLink>
            <NavLink to="/docs">API 文档</NavLink>
          </nav>
          <div className="header-actions">
            <Theme
              menu={{
                open: menu === 'theme',
                toggle: () => setMenu(menu === 'theme' ? undefined : 'theme'),
              }}
            />
            <Link className="admin-link" to="/admin">
              管理入口 <ArrowUpRight size={16} />
            </Link>
            <button
              className="icon nav-toggle"
              aria-label="切换导航"
              aria-controls="nav"
              aria-expanded={menu === 'nav'}
              onClick={() => setMenu(menu === 'nav' ? undefined : 'nav')}
            >
              {menu === 'nav' ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>
      </header>
      <div className="public-route" ref={content}>
        <Outlet />
      </div>
      <footer
        className="public-footer"
        onClick={(event) => {
          const link = (event.target as Element).closest('a');
          if (link?.pathname === pathname && !event.ctrlKey && !event.metaKey && !event.shiftKey)
            returnToTop();
        }}
      >
        <div className="wrap footer-inner">
          <div className="footer-legal">
            <Brand />
            <span>© {new Date().getFullYear()}</span>
          </div>
          <nav aria-label="页脚导航">
            <NavLink to="/gallery">公开图库</NavLink>
            <NavLink to="/docs">API 文档</NavLink>
            <Link to="/admin">
              管理入口 <ArrowUpRight size={15} />
            </Link>
          </nav>
        </div>
      </footer>
      <button
        className="back-to-top"
        hidden={!scrolled}
        aria-label="返回顶部"
        title="返回顶部"
        onClick={returnToTop}
      >
        <ArrowUp size={19} />
      </button>
    </div>
  );
}
const routes = [
  ['/admin', LayoutDashboard, '概览'],
  ['/admin/folders', FolderOpen, '资源文件夹'],
  ['/admin/services', Shuffle, '随机图服务'],
  ['/admin/organize', Sparkles, '智能整理'],
  ['/admin/trash', Trash2, '回收站'],
] as const;
function AdminShell() {
  const auth = useData('auth/me'),
    navigate = useNavigate(),
    location = useLocation(),
    [open, setOpen] = useState(false),
    [menuOpen, setMenuOpen] = useState(false);
  const [compact, setCompact] = useState(false),
    [creating, setCreating] = useState(false);
  const folders = useData<FolderList>('admin/folders');
  const items = folders.data?.items ?? [];
  const folderId =
    location.pathname === '/admin/folders'
      ? (new URLSearchParams(location.search).get('folder') ?? '')
      : undefined;
  const current = folderId
    ? folderRows(items).find((row) => row.folder.id === folderId)
    : undefined;
  const title = routes.find(([path]) => path === location.pathname)?.[2] ?? '设置中心';
  const createFolder = () => {
    setOpen(false);
    setCreating(true);
  };
  const previousRoute = useRef(location.pathname);
  useEffect(() => {
    if (previousRoute.current !== location.pathname) void folders.reload();
    previousRoute.current = location.pathname;
  }, [location.pathname, folders.reload]);
  const content = useRouteEntrance<HTMLElement>(location.pathname);
  const trashTotal = folders.data?.trashTotal ?? 0;
  const accountRows = useRef<{ desktop: HTMLDivElement | null; mobile: HTMLDivElement | null }>({
    desktop: null,
    mobile: null,
  });
  const logout = useAction();
  useEffect(() => {
    setOpen(false);
    setMenuOpen(false);
  }, [location.pathname, location.search]);
  useEffect(() => {
    setMenuOpen(false);
  }, [open]);
  useEffect(() => {
    if (!menuOpen) return;
    const row = open ? accountRows.current.mobile : accountRows.current.desktop;
    if (!row) return;
    const closeMenu = () => {
      setMenuOpen(false);
      row.querySelector<HTMLButtonElement>('.account-button')?.focus();
    };
    row.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const pointerdown = (event: PointerEvent) => {
      if (event.target instanceof Node && !row.contains(event.target)) {
        closeMenu();
        requestAnimationFrame(() => {
          if (row.isConnected && document.activeElement === document.body)
            row.querySelector<HTMLButtonElement>('.account-button')?.focus();
        });
      }
    };
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeMenu();
      }
    };
    document.addEventListener('pointerdown', pointerdown, true);
    document.addEventListener('keydown', keydown, true);
    return () => {
      document.removeEventListener('pointerdown', pointerdown, true);
      document.removeEventListener('keydown', keydown, true);
    };
  }, [menuOpen, open]);
  useEffect(() => {
    const media = matchMedia('(min-width: 651px)');
    const close = () => {
      if (media.matches) setOpen(false);
    };
    media.addEventListener('change', close);
    return () => media.removeEventListener('change', close);
  }, []);
  useEffect(() => {
    if (auth.data) setCsrf(auth.data.csrf);
  }, [auth.data]);
  if (auth.loading) return <Busy />;
  if (auth.error) return <Navigate to="/login" replace />;
  const navigation = (surface: 'desktop' | 'mobile') => (
    <>
      <Brand />
      <nav aria-label="管理导航">
        <div className="sidebar-group">
          {routes.map(([path, Icon, label]) => (
            <NavLink
              key={path}
              title={label}
              to={path}
              end={path === '/admin'}
              onClick={() => setOpen(false)}
            >
              <Icon size={18} />
              <span className="nav-label">{label}</span>
              {path === '/admin/trash' && trashTotal > 0 && (
                <span className="nav-count">{trashTotal}</span>
              )}
            </NavLink>
          ))}
        </div>
        <div className="side-folders">
          <div className="side-caption">
            文件夹
            <button
              className="icon-button"
              onClick={createFolder}
              title="新建文件夹"
              aria-label="快速创建目录"
            >
              <Plus size={16} />
            </button>
          </div>
          <FolderTree items={items} current={folderId} close={() => setOpen(false)} />
        </div>
        <div className="sidebar-group sidebar-group-secondary">
          <NavLink title="设置中心" to="/admin/settings" onClick={() => setOpen(false)}>
            <Settings size={18} />
            <span className="nav-label">设置中心</span>
          </NavLink>
        </div>
      </nav>
      <div
        className="sidebar-bottom"
        ref={(node) => {
          accountRows.current[surface] = node;
        }}
      >
        <button
          type="button"
          className="account-button"
          aria-label={`${auth.data.username} 管理员`}
          aria-haspopup="menu"
          aria-expanded={menuOpen && (surface === 'mobile' ? open : !open)}
          onClick={() => setMenuOpen((value) => !value)}
        >
          <span className="avatar">{auth.data.username[0]?.toUpperCase()}</span>
          <span className="account-text">
            <strong>{auth.data.username}</strong>
            <small>管理员</small>
          </span>
          <ChevronUp size={14} className="account-chevron" aria-hidden="true" />
        </button>
        {menuOpen && (surface === 'mobile' ? open : !open) && (
          <div className="account-menu" role="menu" onKeyDown={navigateMenu}>
            <Link
              role="menuitem"
              to="/admin/settings?tab=security"
              onClick={() => setMenuOpen(false)}
            >
              <KeyRound size={16} />
              修改密码
            </Link>
            <button
              type="button"
              role="menuitem"
              disabled={logout.pending}
              onClick={() => {
                void logout.run(async () => {
                  await api('auth/logout', json('POST'));
                  setCsrf('');
                  navigate('/login');
                }, '');
              }}
            >
              <LogOut size={16} />
              退出登录
            </button>
          </div>
        )}
      </div>
    </>
  );
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <div className={'admin-shell' + (compact ? ' compact' : '')}>
        <aside className="sidebar desktop-sidebar">{navigation('desktop')}</aside>
        <Dialog.Portal>
          <Dialog.Overlay className="navigation-overlay" />
          <Dialog.Content
            className="sidebar mobile-sidebar"
            onEscapeKeyDown={(event) => {
              if (menuOpen) {
                event.preventDefault();
                setMenuOpen(false);
                accountRows.current.mobile
                  ?.querySelector<HTMLButtonElement>('.account-button')
                  ?.focus();
              }
            }}
          >
            <Dialog.Title className="sr-only">管理导航</Dialog.Title>
            <Dialog.Description className="sr-only">
              选择工作区，按 Escape 关闭导航。
            </Dialog.Description>
            <Dialog.Close className="icon-button navigation-close" aria-label="关闭管理导航">
              <X size={20} />
            </Dialog.Close>
            {navigation('mobile')}
          </Dialog.Content>
        </Dialog.Portal>
        <div className="admin-main">
          <header className="admin-header">
            <Dialog.Trigger asChild>
              <button
                className="icon-button menu-button"
                aria-label="展开管理导航"
                aria-expanded={open}
              >
                <Menu size={20} />
              </button>
            </Dialog.Trigger>
            <button
              className="icon-button collapse-sidebar"
              aria-label={compact ? '展开侧栏' : '收起侧栏'}
              aria-expanded={!compact}
              onClick={() => setCompact(!compact)}
            >
              <PanelLeft size={18} />
            </button>
            <nav className="admin-crumb" aria-label="当前位置">
              <span>管理后台</span>
              <ChevronRight size={14} />
              <strong>{title}</strong>
              {current && (
                <>
                  <ChevronRight size={14} />
                  <span title={current.path}>{current.path}</span>
                </>
              )}
            </nav>
            <div style={{ marginLeft: 'auto' }}>
              <Link to="/" target="_blank">
                访问网站 <ArrowUpRight size={14} />
              </Link>
              <Theme />
            </div>
          </header>
          <main className="workspace" ref={content}>
            <Outlet context={{ folders, username: auth.data.username, createFolder }} />
          </main>
        </div>
        {creating && (
          <FolderCreate
            open
            close={() => setCreating(false)}
            folders={items}
            parentId={folderId ?? ''}
            reload={folders.reload}
          />
        )}
      </div>
    </Dialog.Root>
  );
}
const setupPasswordLength = 12;

function AuthSecretInput({
  secret,
  ...props
}: React.ComponentProps<'input'> & { secret: '密码' | '令牌' }) {
  const [visible, setVisible] = useState(false);
  const Icon = secret === '令牌' ? KeyRound : LockKeyhole;
  return (
    <div className="auth-input">
      <Icon size={18} aria-hidden="true" />
      <input
        {...props}
        type={visible ? 'text' : 'password'}
        required
        spellCheck={false}
        autoCapitalize="none"
      />
      <button
        type="button"
        className="icon-button"
        aria-label={(visible ? '隐藏' : '显示') + secret}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => setVisible(!visible)}
      >
        {visible ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  );
}

function SetupToken({ value, onChange }: { value: string; onChange: (token: string) => void }) {
  const [help, setHelp] = useState(false);
  return (
    <div className="field setup-token">
      <div className="setup-token-heading">
        <label htmlFor="setup-token">一次性安装令牌</label>
        <button
          type="button"
          aria-expanded={help}
          aria-controls="token-help"
          onClick={() => setHelp(!help)}
        >
          如何获取
          <ChevronDown size={15} aria-hidden="true" />
        </button>
      </div>
      <AuthSecretInput
        secret="令牌"
        id="setup-token"
        placeholder="粘贴启动日志中的令牌"
        value={value}
        onChange={(event) => onChange(event.target.value.trim())}
        autoComplete="off"
        aria-describedby={help ? 'token-help' : undefined}
      />
      <div id="token-help" hidden={!help}>
        <p>
          在启动日志中找到以下内容，复制该行冒号后的令牌。
          <code>XHImg installation token</code>
        </p>
        <p>
          使用 Docker Compose 时，在项目目录运行以下命令查看日志。
          <code>docker compose logs xhimg</code>
        </p>
        <p>服务重启后，请使用最新的令牌。</p>
      </div>
    </div>
  );
}

function SetupPasswordHint({ length }: { length: number }) {
  const remaining = setupPasswordLength - length;
  return (
    <small id="password-hint" data-ready={remaining <= 0 || undefined}>
      <span aria-live="polite">
        {remaining <= 0 ? (
          <>
            <Check size={15} aria-hidden="true" />
            已满足长度要求
          </>
        ) : length ? (
          `还需 ${remaining} 个字符`
        ) : (
          `至少 ${setupPasswordLength} 个字符`
        )}
      </span>
      <span className="setup-length" aria-hidden="true">
        <span style={{ transform: `scaleX(${Math.min(1, length / setupPasswordLength)})` }} />
      </span>
    </small>
  );
}

function AuthPage({ setup = false }: { setup?: boolean }) {
  const site = useSiteSettings();
  const [capsLock, setCapsLock] = useState(false);
  const checkCapsLock = (event: React.KeyboardEvent<HTMLInputElement>) =>
    setCapsLock(event.getModifierState('CapsLock'));
  const state = useData('setup'),
    navigate = useNavigate(),
    action = useAction({ inlineError: true }),
    [username, setUsername] = useState(''),
    [password, setPassword] = useState(''),
    [token, setToken] = useState('');
  if (state.loading) return <Busy />;
  if (!setup && state.data && !state.data.installed) return <Navigate to="/setup" replace />;
  if (setup && state.data?.installed) return <Navigate to="/login" replace />;
  return (
    <main className="auth-page" data-setup={setup || undefined}>
      <header className="auth-header">
        <Brand />
        <Theme />
      </header>
      {!setup && site && site.loginBackgroundEnabled !== false && (
        <div className="auth-landscape" aria-hidden="true">
          <SiteIllustration key={site.loginBackgroundUrl} url={site.loginBackgroundUrl} />
        </div>
      )}
      <section className="auth-panel">
        <h1>{setup ? '首次安装' : '欢迎回来'}</h1>
        <p>{setup ? '创建唯一的管理员账号，完成后即可登录。' : '使用管理员账号登录图片工作台'}</p>
        <form
          onChange={action.clearError}
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await action.run(
              async () => {
                if (setup) {
                  await api('setup', json('POST', { username, password, token }));
                  navigate('/login');
                } else {
                  const result = await api('auth/login', json('POST', { username, password }));
                  setCsrf(result.csrf);
                  navigate('/admin');
                }
              },
              setup ? '安装完成，请登录' : '',
            );
            if (ok) void state.reload();
          }}
        >
          {setup && <SetupToken value={token} onChange={setToken} />}
          <div className="field">
            <label htmlFor="auth-username">管理员用户名</label>
            <div className="auth-input">
              <UserRound size={18} aria-hidden="true" />
              <input
                id="auth-username"
                name="username"
                placeholder={setup ? '设置用户名' : '请输入用户名'}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                autoCapitalize="none"
                spellCheck={false}
                autoComplete="username"
                maxLength={120}
              />
            </div>
          </div>
          <div className="field">
            <div className="auth-password-label">
              <label htmlFor="auth-password">密码</label>
              {capsLock && <small role="status">大写锁定已开启</small>}
            </div>
            <AuthSecretInput
              secret="密码"
              onKeyDown={checkCapsLock}
              onKeyUp={checkCapsLock}
              onBlur={() => setCapsLock(false)}
              id="auth-password"
              name="password"
              placeholder={setup ? '设置密码' : '请输入密码'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={setup ? setupPasswordLength : 1}
              maxLength={256}
              autoComplete={setup ? 'new-password' : 'current-password'}
              aria-describedby={setup ? 'password-hint' : undefined}
            />
            {setup && <SetupPasswordHint length={password.length} />}
          </div>
          {action.error && (
            <p className="auth-error" role="alert">
              <CircleAlert size={16} aria-hidden="true" />
              {action.error}
            </p>
          )}
          <Button disabled={action.pending} aria-live="polite">
            {action.pending && <LoaderCircle className="spin" size={18} aria-hidden="true" />}
            {action.pending
              ? setup
                ? '正在创建…'
                : '正在登录…'
              : setup
                ? '创建管理员'
                : '登录工作台'}
          </Button>
        </form>
        <Link className="auth-return" to="/">
          <ArrowLeft size={16} aria-hidden="true" />
          返回公共网站
        </Link>
      </section>
    </main>
  );
}
export default function App() {
  const site = useSiteSettings();
  const logoUrl = site?.logoUrl;
  useEffect(() => {
    document.title = `${site?.title ?? 'XHImg'} · 一次整理，随处调用`;
  }, [site?.title]);
  useEffect(() => {
    if (logoUrl === undefined) return;
    const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!icon) return;
    icon.href = logoUrl || '/favicon.svg';
    icon.onerror = () => {
      icon.onerror = null;
      icon.href = '/favicon.svg';
    };
    return () => {
      icon.onerror = null;
    };
  }, [logoUrl]);
  return (
    <Routes>
      <Route element={<PublicShell />}>
        <Route index element={<Home />} />
        <Route path="gallery" element={<Gallery />} />
        <Route path="docs" element={<Docs />} />
      </Route>
      <Route path="login" element={<AuthPage />} />
      <Route path="setup" element={<AuthPage key="setup" setup />} />
      <Route path="admin" element={<AdminShell />}>
        <Route index element={<Overview />} />
        <Route path="services" element={<Services />} />
        <Route path="folders" element={<Resources />} />
        <Route path="organize" element={<Organization />} />
        <Route path="trash" element={<Trash />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>
      <Route
        path="*"
        element={
          <main className="empty">
            <h1>页面不存在</h1>
            <Link to="/">返回首页</Link>
          </main>
        }
      />
    </Routes>
  );
}
