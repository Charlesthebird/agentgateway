import {
	Activity,
	Cable,
	Cpu,
	FileCog,
	KeyRound,
	LayoutDashboard,
	Library,
	type LucideIcon,
	Route,
	Server,
	ShieldCheck,
	SlidersHorizontal
} from 'lucide-react';

/** `keywords` are extra words the search palette matches. */
export type NavTab = {
	to: string;
	label: string;
	exact?: boolean;
	keywords?: string;
	/** More pages this one sidebar row covers, shown as tabs on the page. */
	pages?: readonly NavTab[];
};
export type NavSection = {
	key: string;
	label: string;
	icon: LucideIcon;
	tabs: readonly NavTab[];
	keywords?: string;
};
/** Groups without a title render untitled; the `footer` group sits at the bottom of the sidebar. */
export type NavGroup = { key: string; title?: string; sections: readonly NavSection[] };
export type NavMatch = { group: NavGroup; section: NavSection; tab: NavTab };

export type NavOptions = {
	hasBinds: boolean;
	hasLlm: boolean;
	hasMcp: boolean;
	hasTraffic: boolean;
	dumpMode: boolean;
};

export const FOOTER_GROUP = 'footer';

/** Section icons by key, so pages that point at a section show its sidebar icon. */
export const navIcons = {
	dashboard: LayoutDashboard,
	clients: Cable,
	registry: Library,
	models: Cpu,
	'mcp-servers': Server,
	routing: Route,
	policies: ShieldCheck,
	configuration: FileCog,
	access: KeyRound,
	connections: Cable,
	traffic: Activity,
	settings: SlidersHorizontal
} satisfies Record<string, LucideIcon>;

export function navigationGroups(options: NavOptions): readonly NavGroup[] {
	const { dumpMode, hasLlm, hasMcp } = options;
	const llm = !dumpMode && hasLlm;
	const mcp = !dumpMode && hasMcp;
	const groups: NavGroup[] = [
		{
			key: 'main',
			sections: [
				{
					key: 'dashboard',
					label: 'Dashboard',
					icon: navIcons.dashboard,
					keywords: 'home overview',
					tabs: [{ to: '/', label: 'Dashboard', exact: true }]
				},
				{
					key: 'client-setup',
					label: 'Client Setup',
					icon: navIcons.connections,
					keywords: 'connect clients sdk base url',
					tabs: [
						...(llm || dumpMode ? [{ to: '/llm/client-setup', label: 'LLM' }] : []),
						...(mcp ? [{ to: '/mcp/client-setup', label: 'MCP', keywords: 'server config' }] : [])
					]
				}
			]
		},
		{
			// Each protocol owns its pages; Access spans them. Analytics and logs cover only LLM traffic.
			key: 'build',
			sections: [
				{
					key: 'llm',
					label: 'LLM',
					icon: navIcons.models,
					keywords: 'llm models',
					tabs: [
						// Without models yet, Models opens onboarding.
						// Models and their providers are set up together, so they share one row.
						llm
							? {
									to: '/llm/models',
									label: 'Models',
									keywords: 'providers credentials',
									pages: [{ to: '/llm/providers', label: 'Providers' }]
								}
							: hasLlm || dumpMode
								? { to: '/llm/models', label: 'Models' }
								: { to: '/llm/get-started', label: 'Models' },
						...(llm
							? [
									{ to: '/llm/playground', label: 'Playground', keywords: 'chat try test' },
									{ to: '/llm/policies', label: 'Policies' },
									{ to: '/llm/guardrails', label: 'Guardrails' },
									{ to: '/llm/costs', label: 'Costs', keywords: 'pricing price' },
									{
										to: '/llm/analytics',
										label: 'Analytics',
										keywords: 'usage spend tokens requests errors'
									},
									{ to: '/llm/logs', label: 'Logs', keywords: 'requests' }
								]
							: [])
					]
				},
				{
					key: 'mcp',
					label: 'MCP',
					icon: navIcons['mcp-servers'],
					keywords: 'mcp tools',
					tabs: dumpMode
						? []
						: [
								hasMcp
									? { to: '/mcp/servers', label: 'Servers' }
									: { to: '/mcp/get-started', label: 'Servers' },
								...(mcp
									? [
											{ to: '/mcp/playground', label: 'Playground', keywords: 'tools try test' },
											{ to: '/mcp/policies', label: 'Policies' }
										]
									: [])
							]
				},
				{
					// Keys and sign-in apply to LLM, MCP and the UI alike.
					key: 'access',
					label: 'Access',
					icon: navIcons.access,
					keywords: 'security',
					tabs: dumpMode
						? []
						: [
								{ to: '/access/api-keys', label: 'API Keys', keywords: 'token virtual' },
								{
									to: '/access/authentication',
									label: 'Authentication',
									keywords: 'sign-in jwt oidc login'
								}
							]
				}
			]
		},
		{
			key: 'run',
			sections: [
				{
					key: 'routing',
					label: 'Routing',
					icon: navIcons.routing,
					// CEL drives route matching and policies, so its playground ends Routing.
					tabs: [
						...(dumpMode
							? [
									{ to: '/traffic/listeners', label: 'Listeners' },
									{ to: '/traffic/routes', label: 'Routes' },
									{ to: '/traffic/policies', label: 'Traffic Policies' }
								]
							: options.hasTraffic
								? [
										{ to: '/traffic/gateways', label: 'Gateways' },
										...(options.hasBinds ? [{ to: '/traffic/listeners', label: 'Listeners' }] : []),
										{ to: '/traffic/routes', label: 'Routes' }
									]
								: [{ to: '/traffic/get-started', label: 'Get Started' }]),
						{ to: '/cel', label: 'CEL Playground', keywords: 'expression rule policies' }
					]
				},
				// The config itself, raw.
				{
					key: 'configuration',
					label: 'Configuration',
					icon: navIcons.configuration,
					keywords: 'yaml raw config',
					tabs: dumpMode
						? []
						: [{ to: '/raw-config', label: 'Raw Configuration', exact: true, keywords: 'yaml' }]
				}
			]
		},
		{
			key: FOOTER_GROUP,
			sections: [
				{
					key: 'settings',
					label: 'Settings',
					icon: navIcons.settings,
					keywords: 'preferences',
					tabs: [
						...(dumpMode
							? []
							: [
									{ to: '/settings/ui', label: 'UI', keywords: 'interface' },
									{ to: '/settings/observability', label: 'Observability', keywords: 'tracing' }
								]),
						{ to: '/settings/about', label: 'About', keywords: 'version' }
					]
				}
			]
		}
	];
	return groups
		.map(group => ({ ...group, sections: group.sections.filter(section => section.tabs.length) }))
		.filter(group => group.sections.length);
}

export function tabActive(tab: NavTab, path: string): boolean {
	if (tab.pages?.some(page => tabActive(page, path))) return true;
	if (tab.exact) return path === tab.to;
	return path === tab.to || path.startsWith(`${tab.to}/`);
}

// Most specific tab wins, so nested routes resolve to their own section.
export function matchNavigation(groups: readonly NavGroup[], path: string): NavMatch | undefined {
	let best: NavMatch | undefined;
	for (const group of groups) {
		for (const section of group.sections) {
			for (const tab of section.tabs) {
				if (tabActive(tab, path) && (!best || tab.to.length > best.tab.to.length)) {
					best = { group, section, tab };
				}
			}
		}
	}
	return best;
}

export function breadcrumbTrail(match: NavMatch): string[] {
	const trail = match.group.title
		? [match.group.title, match.section.label]
		: [match.section.label];
	if (match.section.tabs.length > 1 && match.tab.label !== match.section.label) {
		trail.push(match.tab.label);
	}
	return trail;
}

/** A page the search palette can open; `context` names where it sits in the sidebar. */
export type NavPage = {
	to: string;
	label: string;
	context: string;
	keywords: string;
	/** The sidebar section the palette lists the page under before anything is typed. */
	group: string;
	icon: LucideIcon;
};

export function navigationPages(groups: readonly NavGroup[]): NavPage[] {
	const pages = new Map<string, NavPage>();
	for (const group of groups) {
		for (const section of group.sections) {
			for (const tab of section.tabs) {
				const nested = section.tabs.length > 1 && tab.label !== section.label;
				const label = nested ? tab.label : section.label;
				const key = `${tab.to} ${label}`;
				if (pages.has(key)) continue;
				pages.set(key, {
					to: tab.to,
					label,
					context: [group.title, nested ? section.label : undefined].filter(Boolean).join(' › '),
					keywords: [
						nested || tab.label === section.label ? undefined : tab.label,
						tab.keywords,
						section.keywords
					]
						.filter(Boolean)
						.join(' '),
					group: section.label,
					icon: section.icon
				});
			}
		}
	}
	return [...pages.values()];
}

type Searchable = { label: string; context?: string; keywords?: string };

const words = (text: string) =>
	text
		.toLowerCase()
		.split(/[^\p{L}\p{N}]+/u)
		.filter(Boolean);

/** Every query word must start a word of the label, context or keywords; label matches rank first. */
export function searchMatches<T extends Searchable>(items: readonly T[], query: string): T[] {
	const needle = query.trim().toLowerCase();
	const terms = words(needle);
	if (!terms.length) return [...items];
	const rank = (item: T) => {
		const label = item.label.toLowerCase();
		if (label.startsWith(needle)) return 0;
		if (terms.every(term => words(label).some(word => word.startsWith(term)))) return 1;
		return 2;
	};
	return items
		.filter(item => {
			const text = words(`${item.label} ${item.context ?? ''} ${item.keywords ?? ''}`);
			return terms.every(term => text.some(word => word.startsWith(term)));
		})
		.map((item, index) => ({ item, index, rank: rank(item) }))
		.sort((left, right) => left.rank - right.rank || left.index - right.index)
		.map(entry => entry.item);
}
