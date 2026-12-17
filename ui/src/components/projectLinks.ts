const ossProduct = {
	name: 'agentgateway',
	documentation: 'https://agentgateway.dev/docs/standalone/latest/'
};

const product = {
	...ossProduct
};

export const productName = product.name;

export const projectLinks = {
	github: 'https://github.com/agentgateway/agentgateway',
	documentation: product.documentation,
	feedback:
		'https://github.com/agentgateway/agentgateway/issues/new?title=UI%20feedback%3A%20&body=Thanks%20for%20trying%20the%20agentgateway%20UI.%0A%0AWhat%20happened%3F%0A%0AWhat%20did%20you%20expect%20instead%3F%0A%0AAny%20screenshots%2C%20logs%2C%20or%20config%20that%20would%20help%3F'
} as const;
