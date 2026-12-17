import { useNavigate } from '@tanstack/react-router';
import { Button, Tag } from 'antd';
import { GitBranch, Settings } from 'lucide-react';
import { useMemo, useState } from 'react';

import { type LlmSettingsResource, settingsBySource } from '@/api/configResourcesApi';
import { ButtonLink, PageHeader, StatusBanner, Tooltip } from '@/components/Primitives';
import { configWarnings, llmSettingsFields, mcpSettingsFields, modelIdentity } from '@/config';
import {
	runtimeConfigError,
	useConfigDumpMode,
	useConfigResourcesByKind,
	useEnableSurface,
	useRawGatewayConfig,
	useRuntimeInfo,
	useUpdateConfig,
	useUpsertConfigResource
} from '@/hooks';
import { type McpServerEndpoint, mcpTargetEndpoints } from '@/mcp';
import { modelLabel } from '@/modelLabel';
import { outgoingModel } from '@/outgoingModel';
import {
	type CardAction,
	FirstRunHero,
	SurfaceCard,
	type SurfaceCardProps,
	SurfaceCardSkeletons,
	type SurfaceList,
	type SurfaceRow,
	WarningSummary
} from '@/pages/home/Dashboard';
import { McpSettingsDrawer, targetEndpoint, targetKind, transportLabel } from '@/pages/McpServers';
import { ModelProviderBadge, OutgoingModel } from '@/pages/Models';
import { applyLlmSettings, LlmSettingsDrawer } from '@/pages/models/LlmSettingsDrawer';
import { virtualModelSummary } from '@/pages/models/virtualModelUtils';
import {
	backendListSummary,
	effectiveGatewayRouteRef,
	httpPathSummary,
	routeSearchValue
} from '@/pages/TrafficRoutes';
import { ReadonlyModeBanner, TrafficDumpOverview } from '@/pages/traffic/TrafficConfigDumpPanel';
import { useSchemaHelp } from '@/schemaHelp';
import {
	listenerDisplayName,
	type RouteKind,
	routeContexts,
	routeDisplayName,
	trafficGatewayMap,
	trafficStats
} from '@/traffic';
import type {
	GatewayConfig,
	LlmModel,
	LlmProvider,
	LlmVirtualModel,
	TrafficGateway,
	TrafficRoute,
	TrafficTcpRoute
} from '@/types';
import { featureAccess, useAuthentication } from '@/useAuthentication';

type Goal = {
	surface: 'llm' | 'mcp' | 'traffic';
	to: string;
	hash?: string;
	search?: Record<string, string>;
};

/** What each card's start button sets up: the surface it turns on and the page it opens. */
const goals = {
	model: { surface: 'llm', to: '/llm/models', hash: 'add=model' },
	mcp: { surface: 'mcp', to: '/mcp/servers', search: { server: 'new' } },
	traffic: { surface: 'traffic', to: '/traffic/routes' }
} satisfies Record<string, Goal>;

export function HomePage() {
	const mode = useConfigDumpMode();
	const dumpMode = mode.data?.mode === 'dump';
	const enabled = Boolean(mode.data && mode.data.mode !== 'dump');
	const runtime = useRuntimeInfo();
	const hybrid = runtime.data?.ui.configStoreMode === 'hybrid';
	const readOnly = runtime.data?.ui.configStoreMode === 'readOnly';
	const runtimeConfig = runtime.data?.config;
	const rawConfig = useRawGatewayConfig({ enabled });
	const modelQuery = useConfigResourcesByKind('llm.model', { enabled });
	const virtualModelQuery = useConfigResourcesByKind('llm.virtualModel', { enabled });
	const providerQuery = useConfigResourcesByKind('llm.provider', { enabled });
	const llmSettingsQuery = useConfigResourcesByKind('llm.settings', { enabled });
	const mcpTargetQuery = useConfigResourcesByKind('mcp.target', { enabled });
	const mcpSettingsQuery = useConfigResourcesByKind('mcp.settings', { enabled });
	const gatewayQuery = useConfigResourcesByKind('traffic.gateway', { enabled });
	const routeQuery = useConfigResourcesByKind('traffic.route', { enabled });
	const tcpRouteQuery = useConfigResourcesByKind('traffic.tcpRoute', { enabled });
	const queries = [
		runtime,
		rawConfig,
		modelQuery,
		virtualModelQuery,
		providerQuery,
		llmSettingsQuery,
		mcpTargetQuery,
		mcpSettingsQuery,
		gatewayQuery,
		routeQuery,
		tcpRouteQuery
	];
	const pageDataLoading = queries.some(query => query.isLoading);
	const pageDataError =
		queries.find(query => query.error)?.error ?? runtimeConfigError(runtime.data);
	const models = modelQuery.data?.resources.map(resource => resource.value) ?? [];
	const virtualModels = virtualModelQuery.data?.resources ?? [];
	const providers = providerQuery.data?.resources ?? [];
	const mcpEndpoints = mcpTargetEndpoints(mcpTargetQuery.data?.resources);
	const gateways = useMemo(
		() => trafficGatewayMap(gatewayQuery.data?.resources),
		[gatewayQuery.data]
	);
	const llmSettings = settingsBySource(llmSettingsQuery.data?.resources);
	const mcpSettings = settingsBySource(mcpSettingsQuery.data?.resources);
	const warnings = configWarnings(models, mcpEndpoints);
	const authentication = useAuthentication();
	const openFeatures =
		authentication.unavailable || authentication.loading
			? []
			: authentication.features
					.filter(feature => {
						const { all, any, mixed, authorization } = featureAccess(feature);
						return !all.length && !any.length && !mixed && !authorization;
					})
					.map(feature => feature.key.toUpperCase());
	const uiGateway =
		firstGatewayRef(rawConfig.data?.ui?.gateways) ??
		(runtimeConfig?.ui && gateways.default ? 'default' : undefined);
	const update = useUpdateConfig();
	const enable = useEnableSurface();
	const navigate = useNavigate();
	const upsertResource = useUpsertConfigResource();
	const help = useSchemaHelp();
	const hasLlm = Boolean(runtimeConfig?.llm);
	const hasMcp = Boolean(runtimeConfig?.mcp);
	const hasTraffic = Boolean(runtimeConfig?.traffic);
	const hasBinds = Boolean(runtimeConfig?.binds);
	const routes = routeQuery.data?.resources ?? [];
	const tcpRoutes = tcpRouteQuery.data?.resources ?? [];
	const mcpServers = mcpEndpoints.flatMap(endpoint => endpoint.targets);
	const fileOwnedLlmSettings = fileOwnedFields(llmSettingsFields, hybrid, llmSettings.file);
	const fileOwnedMcpSettings = fileOwnedFields(mcpSettingsFields, hybrid, mcpSettings.file);
	const callableModels = models.length + virtualModels.length;
	// A hidden list is unknown, not empty: it must not prompt the user to set the surface up.
	// Either model list hidden means models may exist.
	const modelsUnknown = modelQuery.forbidden || virtualModelQuery.forbidden;
	const mcpServersHidden = mcpTargetQuery.forbidden;
	const gatewaysHidden = gatewayQuery.forbidden;
	const routesHidden = routeQuery.forbidden || tcpRouteQuery.forbidden;
	const traffic = trafficStats({
		binds: rawConfig.data?.binds,
		gateways,
		routes: routes.map(resource => resource.value),
		tcpRoutes: tcpRoutes.map(resource => resource.value)
	} as GatewayConfig);
	const [llmSettingsOpen, setLlmSettingsOpen] = useState(false);
	const [mcpSettingsOpen, setMcpSettingsOpen] = useState(false);

	// Traffic that is only the `default` gateway the UI is served on is the startup scaffold.
	const defaultUiGatewayScaffold =
		uiGateway === 'default' &&
		!hasBinds &&
		!routes.length &&
		!tcpRoutes.length &&
		Object.keys(gateways).join() === 'default';
	// Wait for the config queries, or an empty config reads as a fresh install.
	const firstRun =
		enabled &&
		Boolean(runtimeConfig) &&
		!readOnly &&
		!hasLlm &&
		!hasMcp &&
		(!hasTraffic || defaultUiGatewayScaffold);

	const llmEnabled = hasLlm;
	const mcpEnabled = hasMcp;
	const busy = enable.isPending || update.isPending;

	/** Turns the goal's surface on when it is off, then opens its page. */
	async function startGoal(goal: Goal) {
		enable.reset();
		try {
			if (!runtimeConfig?.[goal.surface]) await enable.mutateAsync({ surface: goal.surface });
		} catch {
			// The enable mutation exposes the save error.
			return;
		}
		await navigate({ to: goal.to, hash: goal.hash, search: goal.search });
	}

	function goalAction(goal: Goal, label: string): CardAction | undefined {
		if (readOnly) return undefined;
		return { label, disabled: busy, onClick: () => void startGoal(goal) };
	}

	if (mode.isLoading || (!dumpMode && pageDataLoading)) {
		return (
			<div className="page-stack dashboard">
				<PageHeader title="Dashboard" />
				<SurfaceCardSkeletons />
			</div>
		);
	}

	if (dumpMode) {
		return (
			<div className="page-stack">
				<PageHeader title="Dashboard" />
				<ReadonlyModeBanner />
				<TrafficDumpOverview dump={mode.data?.dump} />
			</div>
		);
	}

	const trafficRoutes = traffic.httpRoutes + traffic.tcpRoutes;
	const trafficOff = !hasTraffic || defaultUiGatewayScaffold;
	const trafficEmpty = hasBinds
		? traffic.listeners === 0
		: !gatewaysHidden && traffic.gateways === 0;
	const cards: Array<SurfaceCardProps & { surface: 'llm' | 'mcp' | 'traffic' }> = [
		{
			surface: 'llm',
			section: 'models',
			label: 'Models',
			to: '/llm/models',
			state: !llmEnabled ? 'off' : !modelsUnknown && callableModels === 0 ? 'empty' : 'ready',
			count: models.length,
			hidden: modelQuery.forbidden,
			unit: ['model', 'models'],
			details: [
				virtualModels.length ? `${virtualModels.length} virtual` : undefined,
				providers.length
					? `${providers.length} ${providers.length === 1 ? 'provider' : 'providers'}`
					: undefined
			],
			list: modelList(
				models,
				virtualModels.map(resource => resource.value),
				providers.map(resource => resource.value)
			),
			description: 'Send requests to any model through one endpoint.',
			setupText: 'Add a model to serve requests.',
			action: goalAction(goals.model, llmEnabled ? 'Add a model' : 'Try a model'),
			settings: llmEnabled ? (
				<SettingsButton
					label="Model settings"
					disabled={busy}
					onClick={() => setLlmSettingsOpen(true)}
				/>
			) : undefined
		},
		{
			surface: 'mcp',
			section: 'mcp-servers',
			label: 'MCP Servers',
			to: '/mcp/servers',
			state: !mcpEnabled ? 'off' : !mcpServersHidden && mcpServers.length === 0 ? 'empty' : 'ready',
			count: mcpServers.length,
			hidden: mcpServersHidden,
			unit: ['server', 'servers'],
			list: mcpList(mcpEndpoints),
			description: 'Serve tools from your MCP servers on one endpoint.',
			setupText: 'Add a server to serve its tools.',
			action: goalAction(goals.mcp, mcpEnabled ? 'Add an MCP server' : 'Connect MCP tools'),
			settings: mcpEnabled ? (
				<SettingsButton
					label="MCP settings"
					disabled={busy}
					onClick={() => setMcpSettingsOpen(true)}
				/>
			) : undefined
		},
		{
			surface: 'traffic',
			section: 'routing',
			label: 'Routing',
			to: hasBinds ? '/traffic/listeners' : '/traffic/gateways',
			state: trafficOff
				? 'off'
				: trafficEmpty || (!routesHidden && trafficRoutes === 0)
					? 'empty'
					: 'ready',
			count: trafficRoutes,
			hidden: routesHidden,
			unit: ['route', 'routes'],
			details: hasBinds
				? [
						`${traffic.binds} ${traffic.binds === 1 ? 'bind' : 'binds'}`,
						`${traffic.listeners} ${traffic.listeners === 1 ? 'listener' : 'listeners'}`
					]
				: [
						gatewaysHidden
							? 'gateways hidden'
							: `${traffic.gateways} ${traffic.gateways === 1 ? 'gateway' : 'gateways'}`
					],
			list: routeList(rawConfig.data, gateways, gatewaysHidden, [
				...routes.map(resource => ({ kind: 'http' as const, route: resource.value })),
				...tcpRoutes.map(resource => ({ kind: 'tcp' as const, route: resource.value }))
			]),
			description: 'Route HTTP and TCP traffic to your backends.',
			setupText: trafficEmpty
				? `Add a ${hasBinds ? 'listener' : 'gateway'} to serve traffic.`
				: 'Add a route to reach your backends.',
			action: trafficOff
				? goalAction(goals.traffic, 'Route traffic')
				: trafficEmpty
					? hasBinds
						? { label: 'Add a listener', to: '/traffic/listeners' }
						: { label: 'Add a gateway', to: '/traffic/gateways' }
					: goalAction(goals.traffic, 'Add a route')
		}
	];
	const showHero = firstRun && !pageDataError;

	return (
		<div className="page-stack dashboard">
			{showHero ? null : <PageHeader title="Dashboard" />}

			{enable.isError || update.isError ? (
				<StatusBanner state="bad" title="Save failed">
					{enable.error?.message ?? update.error?.message}
				</StatusBanner>
			) : null}

			{pageDataError ? (
				<StatusBanner state="bad" title="Configuration API unavailable">
					{pageDataError.message}
				</StatusBanner>
			) : (
				<>
					<WarningSummary warnings={warnings} />
					{openFeatures.length ? (
						<StatusBanner
							state="warn"
							title={`${openFeatures.join(' and ')} ${openFeatures.length === 1 ? 'does' : 'do'} not require sign-in`}
							action={<ButtonLink to="/access/authentication">Configure authentication</ButtonLink>}
						/>
					) : null}
					{showHero ? (
						<FirstRunHero
							title="Welcome to agentgateway"
							description="Start with a model. Add tools and routes when you need them."
							cards={cards}
						/>
					) : (
						<section className="dash-cards dash-surface-lists" aria-label="Gateway surfaces">
							{cards.map(({ surface, ...card }) => (
								<SurfaceCard key={surface} {...card} />
							))}
						</section>
					)}
				</>
			)}
			{llmSettingsOpen ? (
				<LlmSettingsDrawer
					config={hybrid ? { gateways } : rawConfig.data}
					llm={llmSettings.merged}
					databaseBacked={hybrid}
					readOnlyFields={fileOwnedLlmSettings}
					help={help}
					saving={update.isPending || upsertResource.isPending}
					saveError={update.error?.message ?? upsertResource.error?.message ?? null}
					onClose={() => setLlmSettingsOpen(false)}
					onSave={settings => {
						const onSuccess = () => setLlmSettingsOpen(false);
						if (hybrid) {
							upsertResource.mutate(
								{ kind: 'llm.settings', value: settings as LlmSettingsResource },
								{ onSuccess }
							);
						} else {
							update.mutate(
								next => {
									applyLlmSettings(next, settings);
								},
								{ onSuccess }
							);
						}
					}}
				/>
			) : null}
			{mcpSettingsOpen ? (
				<McpSettingsDrawer
					config={{ gateways }}
					mcp={mcpSettings.merged}
					readOnlyFields={fileOwnedMcpSettings}
					help={help}
					saving={update.isPending || upsertResource.isPending}
					saveError={update.error?.message ?? upsertResource.error?.message ?? null}
					onClose={() => setMcpSettingsOpen(false)}
					onSave={value => {
						upsertResource.mutate(
							{ kind: 'mcp.settings', value },
							{ onSuccess: () => setMcpSettingsOpen(false) }
						);
					}}
				/>
			) : null}
		</div>
	);
}

/** Models, then virtual models, with the Models page's columns. */
function modelList(
	models: LlmModel[],
	virtualModels: LlmVirtualModel[],
	providers: LlmProvider[]
): SurfaceList {
	const rows: SurfaceRow[] = models.map(model => {
		const outgoing = outgoingModel(model, providers);
		return {
			key: `model:${modelIdentity(model)}`,
			link: { to: '/llm/models', hash: `edit=${encodeURIComponent(modelIdentity(model))}` },
			cells: [
				{ content: modelLabel(model), title: modelLabel(model) },
				{ content: <ModelProviderBadge model={model} providers={providers} /> },
				{
					content: <OutgoingModel model={model} providers={providers} />,
					title: outgoing?.value ?? 'Same as requested'
				}
			]
		};
	});
	for (const model of virtualModels) {
		rows.push({
			key: `virtual:${model.name}`,
			// Virtual models have no address of their own.
			link: { to: '/llm/models' },
			cells: [
				{ content: model.name, title: model.name },
				{
					content: (
						<Tag className="provider-badge" icon={<GitBranch size={14} />}>
							Virtual
						</Tag>
					)
				},
				{ content: virtualModelSummary(model), title: virtualModelSummary(model) }
			]
		});
	}
	return {
		columns: [{ title: 'Name', width: '38%' }, { title: 'Provider' }, { title: 'Outgoing model' }],
		rows
	};
}

function mcpList(endpoints: McpServerEndpoint[]): SurfaceList {
	return {
		columns: [
			{ title: 'Name', width: '32%' },
			{ title: 'Transport', width: '34%' },
			{ title: 'Target' }
		],
		rows: endpoints.flatMap(endpoint =>
			endpoint.targets.map((target, index) => {
				const id = endpoint.ids[index] ?? target.name;
				const transport = transportLabel(targetKind(target));
				return {
					key: id,
					link: { to: '/mcp/servers', search: { server: id } },
					cells: [
						{ content: target.name, title: target.name },
						{ content: <Tag>{transport}</Tag>, title: transport },
						{ content: <code>{targetEndpoint(target)}</code>, title: targetEndpoint(target) }
					]
				};
			})
		)
	};
}

/** Listener routes open in the Routes editor; gateway routes have no address, so open the list. */
function routeList(
	config: GatewayConfig | undefined,
	gateways: Record<string, TrafficGateway>,
	gatewaysHidden: boolean,
	gatewayRoutes: Array<{ kind: RouteKind; route: TrafficRoute | TrafficTcpRoute }>
): SurfaceList {
	const row = (
		key: string,
		kind: RouteKind,
		route: TrafficRoute | TrafficTcpRoute,
		name: string,
		parent: string,
		link: SurfaceRow['link']
	): SurfaceRow => {
		const match = kind === 'http' ? httpPathSummary(route) : 'TCP';
		const backends = backendListSummary(route.backends);
		return {
			key,
			link,
			cells: [
				{ content: name, title: name },
				{ content: <Tag>{kind.toUpperCase()}</Tag> },
				{ content: parent, title: parent },
				{ content: match, title: match },
				{ content: backends, title: backends }
			]
		};
	};
	const listenerRows = routeContexts(config).map(context =>
		row(
			`listener:${routeSearchValue(context)}`,
			context.kind,
			context.route,
			routeDisplayName(context.route, context.routeIndex),
			listenerDisplayName(context.listener, context.listenerIndex),
			{ to: '/traffic/routes', search: { route: routeSearchValue(context) } }
		)
	);
	const kindIndex = { http: 0, tcp: 0 };
	const gatewayRows = gatewayRoutes.map(({ kind, route }) => {
		const index = kindIndex[kind]++;
		const attached = route as Parameters<typeof effectiveGatewayRouteRef>[0];
		const gateway =
			effectiveGatewayRouteRef(attached, gateways, kind) || (gatewaysHidden ? '—' : 'Unassigned');
		return row(`${kind}:${index}`, kind, route, routeDisplayName(route, index), gateway, {
			to: '/traffic/routes'
		});
	});
	return {
		columns: [
			{ title: 'Name', width: '22%' },
			{ title: 'Type', width: '84px' },
			{ title: 'Listener or gateway', width: '20%' },
			{ title: 'Match', width: '20%' },
			{ title: 'Backends' }
		],
		rows: [...listenerRows, ...gatewayRows],
		to: '/traffic/routes'
	};
}

function firstGatewayRef(gateways: string | string[] | undefined) {
	return Array.isArray(gateways) ? gateways[0] : gateways;
}

function fileOwnedFields(
	fields: readonly string[],
	hybrid: boolean,
	file: object | undefined
): ReadonlySet<string> {
	if (!hybrid) return new Set();
	return new Set(fields.filter(field => Object.hasOwn(file ?? {}, field)));
}

/** An icon button for a surface's settings drawer; its hit area sits above the card's. */
function SettingsButton(props: { label: string; disabled: boolean; onClick: () => void }) {
	const button = {
		type: 'text',
		size: 'small',
		'aria-label': props.label,
		icon: <Settings size={16} />,
		disabled: props.disabled,
		onClick: props.onClick
	} as const;
	return (
		<Tooltip content="Settings">
			<Button {...button} />
		</Tooltip>
	);
}
