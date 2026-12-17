import { Button } from 'antd';
import { BookOpen, ExternalLink, GitFork, MessageSquarePlus } from 'lucide-react';

import { PageHeader, Panel } from '@/components/Primitives';
import { productName, projectLinks } from '@/components/projectLinks';
import { useRuntimeInfo } from '@/hooks';

const links = [
	{ label: 'GitHub', href: projectLinks.github, icon: GitFork },
	{ label: 'Documentation', href: projectLinks.documentation, icon: BookOpen },
	{ label: 'Feedback', href: projectLinks.feedback, icon: MessageSquarePlus }
] as const;

export function AboutPage() {
	const build = useRuntimeInfo().data?.build;
	const details = [
		['Version', build?.version],
		// A build tagged only by its commit has the same version and revision; show it once.
		...(build?.gitRevision && build.gitRevision === build.version
			? []
			: ([['Git revision', build?.gitRevision]] as const)),
		['Build', build && [build.buildProfile, build.buildTarget].filter(Boolean).join(', ')],
		['Rust', build?.rustVersion]
	] as const;
	return (
		<div className="page-stack">
			<PageHeader title="About" description={`Version and project links for ${productName}.`} />
			<Panel className="about-panel">
				<dl className="about-details">
					{details.map(([label, value]) => (
						<div key={label}>
							<dt>{label}</dt>
							<dd>{value || 'Unknown'}</dd>
						</div>
					))}
				</dl>
				<nav className="about-links" aria-label="Project links">
					{links.map(link => {
						const Icon = link.icon;
						return (
							<Button
								key={link.label}
								href={link.href}
								target="_blank"
								rel="noreferrer"
								icon={<Icon size={16} />}
							>
								{link.label}
								<ExternalLink className="nav-external-icon" size={13} aria-hidden="true" />
							</Button>
						);
					})}
				</nav>
			</Panel>
		</div>
	);
}
