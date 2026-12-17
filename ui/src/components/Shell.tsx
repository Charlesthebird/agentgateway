import { Link, Outlet, useNavigate, useRouterState } from '@tanstack/react-router';
import {
	Tooltip as AntTooltip,
	Breadcrumb,
	Button,
	ConfigProvider,
	Dropdown,
	Layout,
	Menu,
	type MenuProps
} from 'antd';
import {
	BookOpen,
	ChevronDown,
	ChevronRight,
	ChevronsDownUp,
	ChevronsUpDown,
	ExternalLink,
	LogOut,
	Menu as MenuIcon,
	Moon,
	PanelLeft,
	PanelLeftClose,
	PanelLeftOpen,
	Search,
	Sun,
	UserRound
} from 'lucide-react';
import {
	type ReactNode,
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
	useSyncExternalStore
} from 'react';

import { apiBase } from '@/api/base';
import type { RuntimeUser } from '@/api/runtimeApi';
import logoDark from '@/assets/agw-dark.svg';
import logoMark from '@/assets/agw-icon.svg';
import logoLight from '@/assets/agw-light.svg';
import { buildVersionLabel } from '@/buildVersion';
import { copyToClipboard } from '@/clipboard';
import { CommandPalette, type PaletteAction, paletteShortcut } from '@/components/CommandPalette';
import { preloadEditors } from '@/components/lazyEditor';
import {
	breadcrumbTrail,
	FOOTER_GROUP,
	matchNavigation,
	type NavMatch,
	type NavSection,
	navigationGroups,
	navigationPages,
	tabActive
} from '@/components/navigation';
import {
	AlertArea,
	AlertSlot,
	StatusBanner,
	Tooltip,
	useDismissiblePopover
} from '@/components/Primitives';
import { projectLinks } from '@/components/projectLinks';
import { useConfigDumpMode, useRuntimeInfo } from '@/hooks';
import { useTheme } from '@/theme';

const COLLAPSED_KEY = 'sidebar-collapsed';
const OPEN_SECTIONS_KEY = 'sidebar-open-sections';
const SEARCH_KEY = 'action:search';
const DOCS_KEY = 'action:docs';
const THEME_KEY = 'action:theme';
// Matches the stylesheet's breakpoint, below which the sidebar gives way to the topbar menu.
const NARROW_QUERY = '(max-width: 980px)';

export function Shell() {
	const router = useRouterState();
	const navigate = useNavigate();
	const runtime = useRuntimeInfo();
	const mode = useConfigDumpMode();
	const dumpMode = mode.data?.mode === 'dump';
	const sections = runtime.data?.config;
	const { theme, toggleTheme } = useTheme();
	const [collapsed, setCollapsed] = useSidebarCollapsed();
	const [paletteOpen, setPaletteOpen] = useState(false);
	const narrow = useMediaQuery(NARROW_QUERY);
	useEffect(preloadEditors, []);
	const hasLlm = !dumpMode && (sections?.llm ?? true);
	const hasMcp = !dumpMode && (sections?.mcp ?? true);
	const hasTraffic = dumpMode || (sections?.traffic ?? true);
	const hasBinds = dumpMode || (sections?.binds ?? false);
	const navGroups = useMemo(
		() => navigationGroups({ hasLlm, hasMcp, hasTraffic, hasBinds, dumpMode }),
		[hasLlm, hasMcp, hasTraffic, hasBinds, dumpMode]
	);
	const searchPages = useMemo(() => navigationPages(navGroups), [navGroups]);
	const matched = matchNavigation(navGroups, router.location.pathname);
	const currentSection = matched?.section ?? navGroups[0].sections[0];
	const CurrentIcon = currentSection.icon;
	// The narrow menu button already names the section, so the breadcrumb skips it.
	const crumbs = matched
		? breadcrumbTrail(matched).filter(title => !narrow || title !== currentSection.label)
		: [];
	// A main section with several pages is a header that expands; footer sections stay links with page tabs.
	const inFooter = matched?.group.key === FOOTER_GROUP;
	const selectedKeys = matched
		? [matched.section.tabs.length > 1 && !inFooter ? matched.tab.to : matched.section.key]
		: [];
	const mainGroups = navGroups.filter(group => group.key !== FOOTER_GROUP);
	const footerSections = navGroups.find(group => group.key === FOOTER_GROUP)?.sections ?? [];
	const expandableKeys = mainGroups
		.flatMap(group => group.sections)
		.filter(section => section.tabs.length > 1)
		.map(section => section.key);
	const [openKeys, setOpenKeys] = useOpenSections(inFooter ? undefined : matched?.section.key);
	const [popupKeys, setPopupKeys] = useState<string[]>([]);
	const navListRef = useRef<HTMLDivElement>(null);
	// Keep the selected row in view while sections open and gated rows arrive, until the user scrolls.
	const selectedKey = selectedKeys[0];
	useEffect(() => {
		const list = navListRef.current;
		const menu = list?.querySelector('.ant-menu');
		if (collapsed || !selectedKey || !list || !menu) return;
		const observer = new ResizeObserver(() =>
			list.querySelector('.ant-menu-item-selected')?.scrollIntoView({ block: 'nearest' })
		);
		observer.observe(menu);
		const stop = () => observer.disconnect();
		const events = ['wheel', 'pointerdown', 'keydown'] as const;
		for (const name of events) list.addEventListener(name, stop, { once: true, passive: true });
		return () => {
			stop();
			for (const name of events) list.removeEventListener(name, stop);
		};
	}, [collapsed, selectedKey]);
	const allOpen = expandableKeys.every(key => openKeys.includes(key));
	const sectionItem = (section: NavSection, asLink = false) => {
		const Icon = section.icon;
		if (section.tabs.length > 1 && !asLink) {
			return {
				key: section.key,
				icon: <Icon size={16} />,
				label: section.label,
				// antd drops its own selected class when a section starts open, so mark the current one.
				className: section.key === matched?.section.key ? 'nav-section-current' : undefined,
				children: [
					// The rail's flyout names its section above the pages.
					...(collapsed && !narrow
						? [{ type: 'group' as const, key: `${section.key}:title`, label: section.label }]
						: []),
					...section.tabs.map(tab => ({
						key: tab.to,
						label: <Link to={tab.to}>{tab.label}</Link>
					}))
				]
			};
		}
		return {
			key: section.key,
			icon: <Icon size={16} />,
			label: <Link to={section.tabs[0].to}>{section.label}</Link>
		};
	};
	const menuItems = mainGroups.flatMap<NonNullable<MenuProps['items']>[number]>(group =>
		group.title
			? [
					{
						type: 'group',
						key: group.key,
						label: group.title,
						children: group.sections.map(section => sectionItem(section))
					}
				]
			: group.sections.map(section => sectionItem(section))
	);
	const themeLabel = theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';
	const ThemeIcon = theme === 'dark' ? Sun : Moon;
	const docsItem = {
		key: DOCS_KEY,
		icon: <BookOpen size={16} />,
		label: (
			<a
				className="nav-external"
				href={projectLinks.documentation}
				target="_blank"
				rel="noreferrer"
			>
				Documentation
				<ExternalLink className="nav-external-icon" size={13} aria-hidden="true" />
			</a>
		)
	};
	// The row names the theme it switches to.
	const themeItem = {
		key: THEME_KEY,
		icon: <ThemeIcon size={16} />,
		label: theme === 'dark' ? 'Light Theme' : 'Dark Theme'
	};
	const footerItems: NonNullable<MenuProps['items']> = [
		...footerSections.map(section => sectionItem(section, true)),
		docsItem,
		themeItem
	];
	// The narrow layout has no sidebar, so its menu also carries the sidebar's footer controls.
	const mobileItems: MenuProps['items'] = [
		...menuItems,
		{ type: 'divider' },
		{ key: SEARCH_KEY, icon: <Search size={16} />, label: 'Search' },
		...footerItems
	];
	const toggleCollapsed = useCallback(() => setCollapsed(value => !value), [setCollapsed]);
	const actions = useMemo<PaletteAction[]>(
		() => [
			{
				key: 'theme',
				label: themeLabel,
				keywords: 'theme dark light appearance',
				icon: ThemeIcon,
				run: toggleTheme
			},
			// Below the breakpoint there is no sidebar to collapse.
			...(narrow
				? []
				: [
						{
							key: 'collapse',
							label: collapsed ? 'Expand sidebar' : 'Collapse sidebar',
							keywords: 'sidebar navigation menu',
							icon: collapsed ? PanelLeftOpen : PanelLeftClose,
							run: toggleCollapsed
						}
					])
		],
		[themeLabel, ThemeIcon, toggleTheme, narrow, collapsed, toggleCollapsed]
	);
	// Keyboard Enter lands on the item, not its Link; a clicked Link has already navigated.
	const onNavClick: MenuProps['onClick'] = ({ key, domEvent }) => {
		if ((domEvent.target as Element).closest('a')) return;
		if (key === SEARCH_KEY) setPaletteOpen(true);
		else if (key === THEME_KEY) toggleTheme();
		else if (key === DOCS_KEY) window.open(projectLinks.documentation, '_blank', 'noreferrer');
		else if (key.startsWith('/')) navigate({ to: key });
		else {
			const section = navGroups.flatMap(group => group.sections).find(item => item.key === key);
			if (section) navigate({ to: section.tabs[0].to });
		}
	};
	const menuProps = {
		mode: 'inline',
		inlineIndent: 9,
		selectedKeys,
		onClick: onNavClick,
		tooltip: { trigger: ['hover', 'focus'] },
		// The rail opens sections as flyouts, kept apart from the inline open state.
		openKeys: collapsed ? popupKeys : openKeys,
		onOpenChange: (keys: string[]) => {
			if (collapsed) return setPopupKeys(keys);
			const opened = keys.find(key => !openKeys.includes(key));
			setOpenKeys(keys);
			if (opened) requestAnimationFrame(() => revealSection(navListRef.current, opened));
		},
		expandIcon: <ChevronDown className="nav-section-chevron" size={16} aria-hidden="true" />
	} satisfies MenuProps;

	return (
		<Layout className={collapsed ? 'app-shell sidebar-collapsed' : 'app-shell'} hasSider>
			<Layout.Sider
				id="app-sidebar"
				className="sidebar"
				width={257}
				collapsedWidth={72}
				collapsed={collapsed}
				trigger={null}
			>
				<Link to="/" className="brand" aria-label="agentgateway home">
					<img className="brand-logo brand-logo-light" src={logoLight} alt="agentgateway" />
					<img className="brand-logo brand-logo-dark" src={logoDark} alt="agentgateway" />
					<img className="brand-mark" src={logoMark} alt="agentgateway" />
				</Link>
				<div className="sidebar-search-row">
					<SidebarSearch collapsed={collapsed} onOpen={() => setPaletteOpen(true)} />
					{!collapsed && expandableKeys.length > 0 && (
						<SidebarControl
							label={allOpen ? 'Collapse all sections' : 'Expand all sections'}
							side="bottom"
							expanded={allOpen}
							onClick={() => setOpenKeys(allOpen ? [] : expandableKeys)}
							icon={allOpen ? <ChevronsDownUp size={16} /> : <ChevronsUpDown size={16} />}
						/>
					)}
				</div>
				<nav className="sidebar-nav" aria-label="Primary">
					<div className="nav-list" ref={navListRef}>
						{/* Motion is off app-wide; sections animate here, rail flyouts stay instant. */}
						<ConfigProvider theme={{ token: { motion: !collapsed, ...fastMotion } }}>
							<Menu {...menuProps} items={menuItems} />
						</ConfigProvider>
					</div>
					<div className="nav-list nav-footer">
						<Menu {...menuProps} items={footerItems} />
					</div>
					{runtime.data?.build.version && (
						<p className="sidebar-version">
							{collapsed ? null : 'Version '}
							<VersionPill
								version={runtime.data.build.version}
								side={collapsed ? 'right' : 'top'}
							/>
						</p>
					)}
				</nav>
			</Layout.Sider>
			<Layout className="main-area">
				<Layout.Header className="topbar">
					<div className="topbar-left">
						<div className="sidebar-toggle">
							<SidebarControl
								label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
								side="bottom"
								expanded={!collapsed}
								onClick={toggleCollapsed}
								icon={<PanelLeft size={16} />}
							/>
							<span className="sidebar-toggle-divider" aria-hidden="true" />
						</div>
						<div className="mobile-nav">
							<Dropdown
								transitionName=""
								trigger={['click']}
								menu={{ items: mobileItems, selectedKeys, onClick: onNavClick }}
								classNames={{ root: 'mobile-nav-menu' }}
							>
								<Button className="mobile-nav-trigger" icon={<MenuIcon size={16} />}>
									<CurrentIcon size={16} />
									<span>{currentSection.label}</span>
								</Button>
							</Dropdown>
						</div>
						{crumbs.length > 0 && (
							<Breadcrumb
								className="breadcrumb"
								aria-label="Breadcrumb"
								separator={<ChevronRight size={14} />}
								items={crumbs.map(title => ({ title }))}
							/>
						)}
					</div>
					<div className="topbar-controls">
						{runtime.data?.user && <UserMenu user={runtime.data.user} />}
					</div>
				</Layout.Header>
				<Layout.Content className="content">
					<AlertArea>
						{matched && inFooter && <SectionTabs match={matched} />}
						{matched?.tab.pages && <RowPageTabs match={matched} path={router.location.pathname} />}
						<AlertSlot fallback />
						{runtime.data?.configReload && !runtime.data.configReload.synchronized && (
							<StatusBanner state="warn" title="Config reload failed">
								The gateway still runs the last good config. Fix the error, then save.
								{runtime.data.configReload.lastError ? (
									<code className="status-banner-code">{runtime.data.configReload.lastError}</code>
								) : null}{' '}
								<Link to="/raw-config">Open raw configuration</Link>
							</StatusBanner>
						)}
						{runtime.data?.ui.configStoreMode === 'readOnly' && (
							<StatusBanner state="info" title="Read-only mode">
								You can view the config here but not change it.
							</StatusBanner>
						)}
						<Outlet />
					</AlertArea>
				</Layout.Content>
			</Layout>
			<CommandPalette
				open={paletteOpen}
				onOpenChange={setPaletteOpen}
				pages={searchPages}
				actions={actions}
			/>
		</Layout>
	);
}

function useSidebarCollapsed() {
	const [collapsed, setCollapsed] = useState(() => readCollapsed());
	useEffect(() => {
		try {
			localStorage.setItem(COLLAPSED_KEY, String(collapsed));
		} catch {
			// Storage can be unavailable; the choice then lasts for this visit.
		}
	}, [collapsed]);
	return [collapsed, setCollapsed] as const;
}

// Only the section open/close should animate; colour and hover changes stay near instant.
const fastMotion = {
	motionDurationFast: '0.05s',
	motionDurationMid: '0.05s',
	motionDurationSlow: '0.05s'
};

/** Scrolls a just-opened section's pages into view, without pushing its header off the top. */
function revealSection(list: HTMLElement | null, key: string) {
	const title = list?.querySelector<HTMLElement>(`[data-menu-id$="-${key}"]`);
	const pages = title?.nextElementSibling;
	if (!list || !title || !pages) return;
	// scrollHeight is the pages' full height, even while the open animation runs.
	const top = title.getBoundingClientRect().top - list.getBoundingClientRect().top;
	const overflow = top + title.offsetHeight + pages.scrollHeight + 56 - list.clientHeight;
	if (overflow > 0) list.scrollBy({ top: Math.min(overflow, top), behavior: 'smooth' });
}

/** Expanded sidebar sections, stored across visits; the current page's section always opens. */
function useOpenSections(currentKey: string | undefined) {
	const [keys, setKeys] = useState<string[]>(() => {
		try {
			const stored: unknown = JSON.parse(localStorage.getItem(OPEN_SECTIONS_KEY) ?? '[]');
			return Array.isArray(stored) ? stored.filter(key => typeof key === 'string') : [];
		} catch {
			return [];
		}
	});
	useEffect(() => {
		if (currentKey) setKeys(open => (open.includes(currentKey) ? open : [...open, currentKey]));
	}, [currentKey]);
	useEffect(() => {
		try {
			localStorage.setItem(OPEN_SECTIONS_KEY, JSON.stringify(keys));
		} catch {
			// Storage can be unavailable; the choice then lasts for this visit.
		}
	}, [keys]);
	return [keys, setKeys] as const;
}

function readCollapsed() {
	try {
		return localStorage.getItem(COLLAPSED_KEY) === 'true';
	} catch {
		return false;
	}
}

function useMediaQuery(query: string) {
	const subscribe = useCallback(
		(onChange: () => void) => {
			const media = window.matchMedia(query);
			media.addEventListener('change', onChange);
			return () => media.removeEventListener('change', onChange);
		},
		[query]
	);
	return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches);
}

/** A topbar button whose tooltip closes on click, so it does not cover what the click changed. */
function SidebarControl(props: {
	label: string;
	side: 'top' | 'right' | 'bottom';
	icon: ReactNode;
	expanded?: boolean;
	onClick: () => void;
}) {
	const [tip, setTip] = useState(false);
	// Stays shut until the pointer or focus leaves, even if a hover timer fires after the click.
	const clicked = useRef(false);
	const reset = () => {
		clicked.current = false;
	};
	return (
		<AntTooltip
			title={props.label}
			placement={props.side}
			arrow={false}
			motion={{ motionName: '' }}
			trigger={['hover', 'focus']}
			open={tip}
			onOpenChange={next => setTip(next && !clicked.current)}
		>
			<Button
				type="text"
				aria-label={props.label}
				aria-expanded={props.expanded}
				aria-controls={props.expanded === undefined ? undefined : 'app-sidebar'}
				onMouseLeave={reset}
				onBlur={reset}
				onClick={() => {
					clicked.current = true;
					setTip(false);
					props.onClick();
				}}
				icon={props.icon}
			/>
		</AntTooltip>
	);
}

/** The short version; hovering shows the whole one, and clicking copies it. */
function VersionPill(props: { version: string; side: 'right' | 'top' }) {
	const [copied, setCopied] = useState(false);
	useEffect(() => {
		if (!copied) return;
		const timeout = window.setTimeout(() => setCopied(false), 1500);
		return () => window.clearTimeout(timeout);
	}, [copied]);
	return (
		<Tooltip
			side={props.side}
			content={
				<span className="sidebar-version-tip">
					<span className="sidebar-version-full">{props.version}</span>
					<span>{copied ? 'Copied' : 'Click to copy'}</span>
				</span>
			}
		>
			<button
				type="button"
				className="sidebar-version-pill"
				aria-label={`Copy version ${props.version}`}
				onClick={async () => setCopied(await copyToClipboard(props.version))}
			>
				{buildVersionLabel(props.version)}
			</button>
		</Tooltip>
	);
}

function SidebarSearch(props: { collapsed: boolean; onOpen: () => void }) {
	const button = (
		<button
			type="button"
			className="sidebar-search"
			aria-label="Search"
			aria-keyshortcuts={paletteShortcut.aria}
			onClick={props.onOpen}
		>
			<Search size={16} aria-hidden="true" />
			<span className="sidebar-search-label">Search</span>
			<kbd className="sidebar-search-kbd">{paletteShortcut.label}</kbd>
		</button>
	);
	if (!props.collapsed) return button;
	return (
		<Tooltip content={`Search (${paletteShortcut.label})`} side="right">
			{button}
		</Tooltip>
	);
}

/** Tabs for a sidebar row that covers several pages, like Models and Providers. */
function RowPageTabs({ match, path }: { match: NavMatch; path: string }) {
	const tabs = [{ ...match.tab, pages: undefined }, ...(match.tab.pages ?? [])];
	const current = [...tabs].reverse().find(tab => tabActive(tab, path)) ?? tabs[0];
	return (
		<SectionTabs
			match={{
				...match,
				section: { ...match.section, label: match.tab.label, tabs },
				tab: current
			}}
		/>
	);
}

function SectionTabs({ match }: { match: NavMatch }) {
	const { section } = match;
	if (section.tabs.length < 2) return null;
	return (
		<nav className="section-tabs" aria-label={`${section.label} pages`}>
			{section.tabs.map(tab => (
				<Link
					key={tab.to}
					to={tab.to}
					className="section-tab"
					// The matched tab is current, even on a nested route another tab also prefixes.
					activeOptions={{ exact: true }}
					aria-current={tab === match.tab ? 'page' : undefined}
				>
					{tab.label}
				</Link>
			))}
		</nav>
	);
}

function UserMenu({ user }: { user: RuntimeUser }) {
	const [open, setOpen] = useState(false);
	const trigger = useRef<HTMLButtonElement>(null);
	const ref = useDismissiblePopover<HTMLDivElement>(open, () => {
		setOpen(false);
		trigger.current?.focus();
	});
	const label = user.name || user.email || user.subject || 'Signed in';
	const initials = user.name
		? user.name
				.split(/\s+/)
				.slice(0, 2)
				.map(part => Array.from(part)[0])
				.join('')
				.toLocaleUpperCase()
		: Array.from(user.email || user.subject || '')
				.slice(0, 1)
				.join('')
				.toLocaleUpperCase();

	return (
		<div className="user-menu" ref={ref}>
			<Button
				ref={trigger}
				type="text"
				className="user-menu-trigger"
				aria-label={`Account: ${label}`}
				aria-expanded={open}
				aria-controls="user-menu-panel"
				onClick={() => setOpen(!open)}
			>
				<span className="user-avatar" aria-hidden="true">
					{initials || <UserRound size={16} />}
				</span>
				<span className="user-menu-name">{label}</span>
				<ChevronDown size={14} aria-hidden="true" />
			</Button>
			{open && (
				<section id="user-menu-panel" className="user-menu-panel" aria-label="Your account">
					<div className="user-menu-identity">
						<span className="user-menu-caption">Signed in as</span>
						<strong>{label}</strong>
						{user.email && user.email !== label && <span>{user.email}</span>}
					</div>
					{user.canLogout && (
						<form action={`${apiBase}/api/auth/logout`} method="post">
							<Button type="text" block htmlType="submit" icon={<LogOut size={16} />}>
								Sign out
							</Button>
						</form>
					)}
				</section>
			)}
		</div>
	);
}
