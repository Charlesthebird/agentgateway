import type { ConfigResource, ConfigResourceKind } from '@/api/configResourcesApi';
import { type McpServerEndpoint, mcpResourceId, trimTrailingSlash } from '@/mcp';
import { providerNames } from '@/providerName';
import type {
	GatewayConfig,
	LlmConfig,
	LlmGuardrail,
	LlmModel,
	LlmParams,
	LlmProvider,
	LlmVirtualModel,
	McpConfig,
	McpTarget,
	ModelProvider,
	ProviderName,
	VirtualApiKey
} from '@/types';

const promptLogKey = 'gen_ai.prompt';
const completionLogKey = 'gen_ai.completion';
const promptLogExpression = 'llm.prompt';
const completionLogExpression = 'llm.completion.map(c, {"role":"assistant", "content": c})';

export type AccessLogConfig = {
	add?: Record<string, string>;
	database?: {
		llm?: 'metadata' | 'full';
		add?: Record<string, string>;
	};
};

function hasLegacyUiPromptCompletionMappings(add: Record<string, string> | undefined) {
	return (
		add?.[promptLogKey] === promptLogExpression &&
		add?.[completionLogKey] === completionLogExpression
	);
}

export const llmSettingsFields = ['gateways', 'port', 'tls'] as const;

export const mcpSettingsFields = [
	'gateways',
	'port',
	'statefulMode',
	'prefixMode',
	'failureMode',
	'sseKeepAlive',
	'dnsRebindingProtection',
	'server'
] as const;

export const coreProviderNames = new Set<ProviderName>([
	'openai',
	'anthropic',
	'gemini',
	'vertex',
	'bedrock',
	'azure',
	'copilot',
	'databricks',
	'typesafe',
	'custom'
]);

export function providerLabel(provider: ModelProvider | null): string {
	if (!provider) return '';
	if (typeof provider === 'string') return provider;
	if ('reference' in provider) return 'reference';
	return 'custom';
}

export function providerReferenceName(provider: ModelProvider | null): string | null {
	if (!provider) return null;
	if (typeof provider === 'object' && 'reference' in provider) return provider.reference;
	return null;
}

export function providerDisplayName(provider: ProviderName | string): string {
	const names: Record<string, string> = {
		openai: 'OpenAI',
		openAI: 'OpenAI',
		anthropic: 'Anthropic',
		gemini: 'Gemini',
		vertex: 'Gemini Enterprise (GCP Vertex)',
		bedrock: 'Amazon Bedrock',
		azure: 'Azure',
		copilot: 'GitHub Copilot',
		databricks: 'Databricks',
		typesafe: 'TypeSafe',
		cohere: 'Cohere',
		ollama: 'Ollama',
		baseten: 'Baseten',
		cerebras: 'Cerebras',
		deepinfra: 'DeepInfra',
		deepseek: 'DeepSeek',
		groq: 'Groq',
		huggingface: 'Hugging Face',
		mistral: 'Mistral AI',
		openrouter: 'OpenRouter',
		togetherai: 'Together AI',
		xai: 'xAI (Grok)',
		fireworks: 'Fireworks AI',
		meta: 'Meta',
		perplexity: 'Perplexity',
		nebius: 'Nebius Token Factory',
		coreweave: 'CoreWeave Serverless Inference',
		custom: 'Custom'
	};
	return names[provider] ?? provider;
}

export function visibleProviderNames(showAll: boolean): ProviderName[] {
	const core = providerNames.filter(name => coreProviderNames.has(name));
	if (!showAll) return core;
	const tail = providerNames
		.filter(name => !coreProviderNames.has(name))
		.sort((left, right) => providerDisplayName(left).localeCompare(providerDisplayName(right)));
	return [...core, ...tail];
}

export function invalidProviderApiKey(value: LlmParams['apiKey'] | undefined) {
	if (value === null || value === undefined) return false;
	if (typeof value === 'string') return !value.trim() || value.trim() === '$';
	if (typeof value === 'object' && 'file' in value) return !value.file.trim();
	return false;
}

export function cloneConfig(config: GatewayConfig): GatewayConfig {
	return structuredClone(config);
}

export function ensureLlm(config: GatewayConfig): LlmConfig {
	config.llm ??= { models: [] };
	return config.llm;
}

export function ensureMcp(config: GatewayConfig): McpConfig {
	if (!config.mcp) {
		config.mcp = { targets: [] };
	}
	if (!Array.isArray(config.mcp.targets)) {
		config.mcp.targets = [];
	}
	return config.mcp;
}

export function startupGatewayRefs(config: GatewayConfig | undefined): string | string[] {
	const gateways = config?.ui?.gateways;
	if (gateways && (!Array.isArray(gateways) || gateways.length > 0)) return gateways;
	if (config?.gateways?.default) return 'default';
	return Object.keys(config?.gateways ?? {})[0] ?? 'default';
}

function ensureStartupGateway(config: GatewayConfig, gateways: string | string[]) {
	if (Object.keys(config.gateways ?? {}).length) return;
	const occupiedPorts = new Set([
		...(config.binds ?? []).map(bind => bind.port),
		config.llm ? (config.llm.port ?? 4000) : undefined,
		config.mcp ? (config.mcp.port ?? 3000) : undefined
	]);
	let port = 4000;
	while (occupiedPorts.has(port)) port++;
	const name = (Array.isArray(gateways) ? gateways[0] : gateways).split('/')[0];
	config.gateways = { [name]: { port } };
}

export function startupLlmConfig(
	config: GatewayConfig,
	gateways = startupGatewayRefs(config)
): LlmConfig {
	ensureStartupGateway(config, gateways);
	return { gateways };
}

export function startupMcpConfig(
	config: GatewayConfig,
	gateways = startupGatewayRefs(config)
): McpConfig {
	ensureStartupGateway(config, gateways);
	return { gateways };
}

export function modelIdentity(model: LlmModel): string {
	return model.id || model.name;
}

export function isDatabaseConfigResource(
	resources: ConfigResource<ConfigResourceKind>[] | undefined,
	kind: ConfigResourceKind,
	id: string
) {
	return (resources ?? []).some(
		resource => resource.kind === kind && resource.id === id && resource.source === 'database'
	);
}

type LlmPolicyWithGuardrails = NonNullable<LlmConfig['policies']> & {
	guardrails?: LlmGuardrail | null;
};

function ensureLlmPolicies(config: GatewayConfig): LlmPolicyWithGuardrails {
	const llm = ensureLlm(config);
	llm.policies ??= {};
	return llm.policies as LlmPolicyWithGuardrails;
}

export function setLlmGuardrails(config: GatewayConfig, guardrails: LlmGuardrail | null) {
	const policies = ensureLlmPolicies(config);
	if (guardrails) policies.guardrails = guardrails;
	else delete policies.guardrails;
}

/** Returns the policies of the top-level MCP config, or of the endpoint at `endpoint`. */
export function mcpPolicies(mcp: McpConfig | null | undefined, endpoint?: string) {
	const scope = endpoint
		? mcp?.endpoints?.find(item => trimTrailingSlash(item.path) === endpoint)
		: mcp;
	return scope?.policies as Record<string, unknown> | null | undefined;
}

export function ensureMcpPolicies(config: GatewayConfig, endpoint?: string) {
	const mcp = ensureMcp(config);
	let scope: { policies?: unknown } = mcp;
	if (endpoint) {
		mcp.endpoints ??= [];
		let entry = mcp.endpoints.find(item => trimTrailingSlash(item.path) === endpoint);
		if (!entry) {
			entry = { path: endpoint };
			mcp.endpoints.push(entry);
		}
		scope = entry;
	}
	scope.policies ??= {};
	return scope.policies as Record<string, unknown>;
}

export function upsertApiKey(
	config: GatewayConfig,
	key: VirtualApiKey,
	llmOnly: boolean,
	previousId?: string
) {
	if (!llmOnly) config.apiKeys ??= [];
	const keys = llmOnly ? config.llm?.policies?.apiKey?.keys : config.apiKeys;
	if (!keys) throw new Error('The LLM API key policy is missing. Reload before editing this key.');
	if (!previousId) {
		keys.push(key);
		return;
	}
	const index = keys.findIndex((item, i) => {
		const metadata = item.metadata as Record<string, unknown> | undefined;
		return (metadata?.['agentgateway.dev/id'] || `@index:${i}`) === previousId;
	});
	if (index < 0) throw new Error('This API key no longer exists. Reload the key list.');
	keys[index] = key;
}

export function promptCompletionLoggingEnabled(accessLog: AccessLogConfig | undefined) {
	if (accessLog?.database?.llm) return accessLog.database.llm === 'full';

	// Treat mappings previously generated by this UI as full logging until the
	// setting is next saved. Arbitrary mappings using the same keys remain
	// independent from this managed setting.
	return [accessLog?.database?.add, accessLog?.add].some(hasLegacyUiPromptCompletionMappings);
}

export function setPromptCompletionLogging(config: GatewayConfig, enabled: boolean) {
	if (!config.frontendPolicies) config.frontendPolicies = {};
	const frontendPolicies = config.frontendPolicies;
	if (!frontendPolicies.accessLog) frontendPolicies.accessLog = {};
	const accessLog = frontendPolicies.accessLog as AccessLogConfig;
	accessLog.database ??= {};
	accessLog.database.llm = enabled ? 'full' : 'metadata';

	// Database-only mappings previously owned by this UI are superseded by the
	// normalized payload. Preserve custom mappings, and preserve top-level
	// mappings because they may also be consumed by stdout or OTLP.
	const databaseAdd = accessLog.database.add;
	if (databaseAdd && hasLegacyUiPromptCompletionMappings(databaseAdd)) {
		delete databaseAdd[promptLogKey];
		delete databaseAdd[completionLogKey];
		if (Object.keys(databaseAdd).length === 0) delete accessLog.database.add;
	}
}

export function uiLogAttributeExpressions(config: GatewayConfig | undefined) {
	return {
		user: config?.config?.standardAttributes?.user ?? '',
		group: config?.config?.standardAttributes?.group ?? ''
	};
}

export function setUiLogAttributeExpressions(
	config: GatewayConfig,
	values: { user: string; group: string }
) {
	config.config ??= {};
	config.config.standardAttributes ??= {};
	const attributes = config.config.standardAttributes;
	const user = values.user.trim();
	const group = values.group.trim();
	if (user) attributes.user = user;
	else delete attributes.user;
	if (group) attributes.group = group;
	else delete attributes.group;
	if (Object.keys(attributes).length === 0) delete config.config.standardAttributes;
	if (Object.keys(config.config).length === 0) delete config.config;
}

export function modelWarnings(model: LlmModel): string[] {
	const warnings: string[] = [];
	if (!model.provider) warnings.push('Provider is required.');
	const provider = providerLabel(model.provider);
	if (provider === 'reference') {
		if (!providerReferenceName(model.provider)) warnings.push('Provider reference is required.');
		const extraParams = Object.keys(model.params ?? {}).filter(key => key !== 'model');
		if (extraParams.length > 0) warnings.push('Referenced models can only set the upstream model.');
		if (!model.name.trim()) warnings.push('Model name is required.');
		return warnings;
	}
	if (!model.name.trim()) warnings.push('Model name is required.');
	if (provider === 'vertex' && !model.params?.vertexProject) {
		warnings.push('Vertex models should set a project.');
	}
	if (provider === 'bedrock' && !model.params?.awsRegion) {
		warnings.push('Bedrock models should set an AWS region.');
	}
	if (provider === 'azure' && !model.params?.azureResourceName) {
		warnings.push('Azure models should set a resource name.');
	}
	if (provider === 'databricks' && !model.params?.databricksWorkspace) {
		warnings.push('Databricks models should set a workspace.');
	}
	return warnings;
}

/** A config problem: what's wrong, the fix, and the user's config beside a corrected example. */
export type ConfigWarning = {
	message: string;
	fix?: string;
	docsUrl?: string;
	actual?: unknown;
	example?: unknown;
};

const modelParamExamples: Record<string, Record<string, string>> = {
	vertex: { vertexProject: 'my-project' },
	bedrock: { awsRegion: 'us-east-1' },
	azure: { azureResourceName: 'my-resource' }
};

export function configWarnings(
	models: LlmModel[],
	mcpEndpoints: McpServerEndpoint[]
): ConfigWarning[] {
	const warnings: ConfigWarning[] = [];
	const unnamed = models.filter(model => !model.id);
	const duplicateNames = Array.from(
		new Set(
			unnamed.map(model => model.name).filter((name, index, names) => names.indexOf(name) !== index)
		)
	);
	if (duplicateNames.length > 0) {
		// Only name and provider, so the shown YAML never carries params such as an API key.
		const actual = unnamed
			.filter(model => duplicateNames.includes(model.name))
			.map(model => ({ name: model.name, provider: model.provider }));
		warnings.push({
			message: `Duplicate model names: ${duplicateNames.join(', ')}`,
			fix: 'Give each entry a unique id.',
			docsUrl:
				'https://agentgateway.dev/docs/standalone/latest/documentation/llm/about/#combine-patterns',
			actual: { models: actual },
			example: {
				models: actual.map((model, index) => ({ id: `${model.name}-${index + 1}`, ...model }))
			}
		});
	}
	const duplicateIds = Array.from(
		new Set(
			models
				.map(model => model.id)
				.filter((id): id is string => Boolean(id))
				.filter((id, index, ids) => ids.indexOf(id) !== index)
		)
	);
	if (duplicateIds.length > 0) {
		const actual = models.filter(model => model.id && duplicateIds.includes(model.id));
		warnings.push({
			message: `Duplicate model IDs: ${duplicateIds.join(', ')}`,
			fix: 'Make each id unique.',
			actual: { models: actual.map(model => ({ id: model.id, name: model.name })) },
			example: {
				models: actual.map((model, index) => ({ id: `${model.id}-${index + 1}`, name: model.name }))
			}
		});
	}
	for (const model of models) {
		const params = modelParamExamples[providerLabel(model.provider)];
		const { apiKey: _apiKey, ...shownParams } = model.params ?? {};
		for (const warning of modelWarnings(model)) {
			// The provider's "should set" warnings name the param in `params`.
			const missingParam = params && warning.includes('should set') ? params : undefined;
			warnings.push({
				message: `${model.name || 'Unnamed model'}: ${warning}`,
				...(missingParam
					? {
							actual: { name: model.name, params: shownParams },
							example: { name: model.name, params: { ...shownParams, ...missingParam } }
						}
					: {})
			});
		}
	}
	const duplicateMcpTargets = mcpEndpoints.flatMap(endpoint =>
		endpoint.targets
			.map(target => target.name)
			.filter((name, index, names) => names.indexOf(name) !== index)
			.map(name => mcpResourceId(name, endpoint.path))
	);
	if (duplicateMcpTargets.length > 0) {
		warnings.push({
			message: `Duplicate MCP server names: ${Array.from(new Set(duplicateMcpTargets)).join(', ')}`,
			fix: 'Rename one of the servers.'
		});
	}
	return warnings;
}

export function makeEmptyModel(): LlmModel {
	return {
		name: '',
		provider: null,
		params: {
			model: ''
		}
	} as unknown as LlmModel;
}

export function makeEmptyVirtualModel(model = ''): LlmVirtualModel {
	return {
		name: '',
		routing: {
			weighted: {
				targets: [{ model, weight: 1 }]
			}
		}
	};
}

export function makeEmptyLlmProvider(): LlmProvider {
	return {
		name: '',
		provider: null
	} as unknown as LlmProvider;
}

export function makeEmptyMcpTarget(): McpTarget {
	return {
		name: '',
		mcp: {
			host: 'localhost',
			port: 8080,
			path: '/mcp'
		}
	};
}

export function enableTrafficConfig(config: GatewayConfig, port = 8080) {
	if (!('gateways' in config)) {
		config.gateways = { public: { port } };
	}
}
