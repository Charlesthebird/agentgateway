import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
	breadcrumbTrail,
	matchNavigation,
	type NavOptions,
	navigationGroups,
	navigationPages,
	searchMatches,
	tabActive
} from '#components/navigation.ts';

const configured: NavOptions = {
	hasBinds: false,
	hasLlm: true,
	hasMcp: true,
	hasTraffic: true,
	dumpMode: false
};

const configuration = ['Configuration', ['/raw-config']];
const access = ['Access', ['/access/api-keys', '/access/authentication']];
const settings = ['Settings', ['/settings/ui', '/settings/observability', '/settings/about']];

const tree = (options: NavOptions) =>
	navigationGroups(options).map(group => [
		group.title ?? group.key,
		group.sections.map(section => [section.label, section.tabs.map(tab => tab.to)])
	]);

const routing = ['Routing', ['/traffic/gateways', '/traffic/routes', '/cel']];

test('configured gateways list every page in a flat set of sections', () => {
	assert.deepEqual(tree(configured), [
		[
			'main',
			[
				['Dashboard', ['/']],
				['Client Setup', ['/llm/client-setup', '/mcp/client-setup']]
			]
		],
		[
			'build',
			[
				[
					'LLM',
					[
						'/llm/models',
						'/llm/playground',
						'/llm/policies',
						'/llm/guardrails',
						'/llm/costs',
						'/llm/analytics',
						'/llm/logs'
					]
				],
				['MCP', ['/mcp/servers', '/mcp/playground', '/mcp/policies']],
				access
			]
		],
		['run', [routing, configuration]],
		['footer', [settings]]
	]);
});

test('listeners join routing when the gateway has binds', () => {
	const section = navigationGroups({ ...configured, hasBinds: true })
		.flatMap(group => group.sections)
		.find(section => section.key === 'routing');
	assert.deepEqual(
		section?.tabs.map(tab => tab.label),
		['Gateways', 'Listeners', 'Routes', 'CEL Playground']
	);
});

test('unconfigured areas fall back to their get started pages', () => {
	const groups = tree({ ...configured, hasLlm: false, hasMcp: false, hasTraffic: false });
	assert.deepEqual(groups, [
		['main', [['Dashboard', ['/']]]],
		['build', [['LLM', ['/llm/get-started']], ['MCP', ['/mcp/get-started']], access]],
		['run', [['Routing', ['/traffic/get-started', '/cel']], configuration]],
		['footer', [settings]]
	]);
});

test('dump mode keeps a read-only subset', () => {
	assert.deepEqual(tree({ ...configured, hasBinds: true, dumpMode: true }), [
		[
			'main',
			[
				['Dashboard', ['/']],
				['Client Setup', ['/llm/client-setup']]
			]
		],
		['build', [['LLM', ['/llm/models']]]],
		['run', [['Routing', ['/traffic/listeners', '/traffic/routes', '/traffic/policies', '/cel']]]],
		['footer', [['Settings', ['/settings/about']]]]
	]);
});

test('the most specific tab owns the route', () => {
	const groups = navigationGroups(configured);
	const trail = (path: string) => {
		const match = matchNavigation(groups, path);
		return match && breadcrumbTrail(match);
	};
	assert.deepEqual(trail('/'), ['Dashboard']);
	assert.deepEqual(trail('/llm/client-setup'), ['Client Setup', 'LLM']);
	assert.deepEqual(trail('/mcp/client-setup'), ['Client Setup', 'MCP']);
	assert.deepEqual(trail('/llm/guardrails'), ['LLM', 'Guardrails']);
	assert.deepEqual(trail('/access/api-keys'), ['Access', 'API Keys']);
	assert.deepEqual(trail('/access/authentication'), ['Access', 'Authentication']);
	assert.deepEqual(trail('/llm/logs'), ['LLM', 'Logs']);
	assert.deepEqual(trail('/llm/models'), ['LLM', 'Models']);
	assert.deepEqual(trail('/llm/costs'), ['LLM', 'Costs']);
	assert.deepEqual(trail('/llm/playground'), ['LLM', 'Playground']);
	assert.deepEqual(trail('/mcp/playground'), ['MCP', 'Playground']);
	assert.deepEqual(trail('/mcp/servers'), ['MCP', 'Servers']);
	assert.deepEqual(trail('/raw-config'), ['Configuration']);
	assert.deepEqual(trail('/cel'), ['Routing', 'CEL Playground']);
	assert.deepEqual(trail('/settings/ui'), ['Settings', 'UI']);
	assert.deepEqual(trail('/settings/observability'), ['Settings', 'Observability']);
	assert.deepEqual(trail('/settings/about'), ['Settings', 'About']);
	assert.equal(trail('/raw-config/extra'), undefined);
	assert.equal(trail('/login'), undefined);
});

test('the providers page belongs to the Models row', () => {
	const groups = navigationGroups(configured);
	const match = matchNavigation(groups, '/llm/providers');
	assert.equal(match?.section.key, 'llm');
	assert.equal(match?.tab.to, '/llm/models');
	assert.deepEqual(match && breadcrumbTrail(match), ['LLM', 'Models']);
	const models = {
		to: '/llm/models',
		label: 'Models',
		pages: [{ to: '/llm/providers', label: 'Providers' }]
	};
	assert.ok(tabActive(models, '/llm/models'));
	assert.ok(tabActive(models, '/llm/providers'));
	assert.ok(tabActive(models, '/llm/providers/openai'));
	assert.ok(!tabActive(models, '/llm/playground'));
	assert.ok(!tabActive({ to: '/llm/models', label: 'Models' }, '/llm/providers'));
	// Providers has no row of its own, but search still finds it through Models.
	const pages = navigationPages(groups);
	assert.ok(!pages.some(page => page.to === '/llm/providers'));
	assert.equal(searchMatches(pages, 'providers')[0]?.to, '/llm/models');
});

test('search finds pages by label, place and synonym', () => {
	const pages = navigationPages(navigationGroups(configured));
	const first = (query: string) => searchMatches(pages, query)[0]?.to;
	assert.equal(first('keys'), '/access/api-keys');
	assert.equal(first('KEY'), '/access/api-keys');
	assert.equal(first('auth'), '/access/authentication');
	assert.equal(first('virtual'), '/access/api-keys');
	assert.equal(first('logs'), '/llm/logs');
	assert.equal(first('cost'), '/llm/costs');
	assert.equal(first('home'), '/');
	assert.equal(first('connect'), '/llm/client-setup');
	assert.equal(first('llm guard'), '/llm/guardrails');
	assert.equal(first('mcp pol'), '/mcp/policies');
	assert.equal(first('llm pol'), '/llm/policies');
	assert.deepEqual(searchMatches(pages, 'no such page'), []);
	assert.equal(searchMatches(pages, '').length, pages.length);
	const keys = pages.find(page => page.to === '/access/api-keys');
	assert.equal(keys?.label, 'API Keys');
	assert.equal(keys?.context, 'Access');
	assert.equal(keys?.group, 'Access');
	assert.ok(pages.every(page => page.icon));
	assert.deepEqual(
		pages.filter(page => page.group === 'Settings').map(page => page.label),
		['UI', 'Observability', 'About']
	);
	// A one-page section is listed by its own name; its page's label still finds it.
	assert.equal(first('raw'), '/raw-config');
	assert.equal(first('cel'), '/cel');
	assert.equal(pages.find(page => page.to === '/cel')?.group, 'Routing');
});

test('a page listed under its section name is still found by its own name', () => {
	const pages = navigationPages(navigationGroups({ ...configured, dumpMode: true }));
	assert.equal(searchMatches(pages, 'setup')[0]?.to, '/llm/client-setup');
});

test('search matches the start of words, not text inside them', () => {
	const pages = navigationPages(navigationGroups(configured));
	const labels = (query: string) => searchMatches(pages, query).map(page => page.label);
	assert.ok(!labels('se').includes('Logs'));
	assert.ok(!labels('se').includes('Analytics'));
	assert.ok(labels('se').includes('Servers'));
	assert.ok(labels('requ').includes('Logs'));
	assert.ok(!labels('uests').includes('Logs'));
	assert.equal(labels('mod')[0], 'Models');
	assert.equal(searchMatches([{ label: 'Switch to dark theme' }], 'dark').length, 1);
	assert.equal(searchMatches([{ label: 'Switch to dark theme' }], 'ark').length, 0);
});
