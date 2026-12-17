import { ChevronDown } from 'lucide-react';
import { type ReactNode, useCallback, useId, useState } from 'react';

import { StatusBanner, YamlBlock } from '@/components/Primitives';
import type { ConfigWarning } from '@/config';

const sentence = (message: string) => `${message.replace(/\.$/, '')}.`;

/** Config problems as a list: what's wrong, the fix, docs, and the config beside an example. */
export function ConfigWarningList(props: {
	warnings: Array<ConfigWarning & { action?: ReactNode }>;
}) {
	return (
		<ul
			className={props.warnings.length > 1 ? 'config-warning-list numbered' : 'config-warning-list'}
		>
			{props.warnings.map((warning, index) => (
				// Two models can share a message, and the list is rebuilt in config order.
				// biome-ignore lint/suspicious/noArrayIndexKey: see above.
				<li key={`${index}:${warning.message}`}>
					{props.warnings.length > 1 ? (
						<span className="config-warning-number" aria-hidden="true">
							{index + 1}
						</span>
					) : null}
					<div className="config-warning-body">
						<span>
							<strong>{sentence(warning.message)}</strong> {warning.fix}{' '}
							{warning.docsUrl ? (
								<a href={warning.docsUrl} target="_blank" rel="noreferrer">
									Docs
								</a>
							) : null}{' '}
							{warning.action}
						</span>
						{warning.actual !== undefined && warning.example !== undefined ? (
							<div className="config-warning-columns">
								<div>
									<span className="config-warning-label">Your config</span>
									<YamlBlock value={warning.actual} />
								</div>
								<div>
									<span className="config-warning-label">Example</span>
									<YamlBlock value={warning.example} />
								</div>
							</div>
						) : null}
					</div>
				</li>
			))}
		</ul>
	);
}

/**
 * Config problems in one banner. Closed, each gets one line, cut off with "…" when it doesn't fit;
 * only a single short warning with nothing more to show skips the toggle.
 */
export function ConfigWarningsBanner(props: {
	warnings: Array<ConfigWarning & { action?: ReactNode }>;
}) {
	const [open, setOpen] = useState(false);
	const toggle = useCallback(() => setOpen(value => !value), []);
	const listId = useId();
	const [overflows, setOverflows] = useState(false);
	const { warnings } = props;
	const count = warnings.length;
	const hasMore = count > 1 || warnings.some(warning => warning.actual !== undefined);
	// A callback ref, since the list can mount after this component (in a page's alert slot).
	// biome-ignore lint/correctness/useExhaustiveDependencies: re-measures when the warnings change.
	const lines = useCallback(
		(list: HTMLOListElement) => {
			const measure = () =>
				setOverflows(
					[...list.querySelectorAll('.dash-warning-first')].some(
						line => line.scrollWidth > line.clientWidth + 1
					)
				);
			measure();
			const observer = new ResizeObserver(measure);
			observer.observe(list);
			return () => observer.disconnect();
		},
		[warnings]
	);
	if (!count) return null;
	const collapsible = hasMore || overflows || open;
	return (
		<StatusBanner
			state="warn"
			layout="row"
			title={`${count} ${count === 1 ? 'warning' : 'warnings'}`}
			onToggle={collapsible ? toggle : undefined}
			action={
				collapsible ? (
					// The banner's click toggles; a button so keyboards can reach it.
					<button
						type="button"
						className="status-banner-chevron"
						aria-label={open ? 'Hide warnings' : 'Show warnings'}
						aria-expanded={open}
						aria-controls={listId}
					>
						<ChevronDown
							size={16}
							className={open ? 'dash-rotate' : undefined}
							aria-hidden="true"
						/>
					</button>
				) : undefined
			}
		>
			{open ? (
				<div id={listId}>
					<ConfigWarningList warnings={warnings} />
				</div>
			) : (
				<ol id={listId} ref={lines} className="dash-warning-lines">
					{warnings.map((warning, index) => (
						// biome-ignore lint/suspicious/noArrayIndexKey: two warnings can share a message.
						<li key={`${index}:${warning.message}`}>
							{count > 1 ? (
								<span className="config-warning-number" aria-hidden="true">
									{index + 1}
								</span>
							) : null}
							<span className="dash-warning-first">
								<strong>{sentence(warning.message)}</strong> {warning.fix}{' '}
								{warning.docsUrl ? (
									<a href={warning.docsUrl} target="_blank" rel="noreferrer">
										Docs
									</a>
								) : null}{' '}
								{warning.action}
								{warning.actual !== undefined ? ' …' : null}
							</span>
						</li>
					))}
				</ol>
			)}
		</StatusBanner>
	);
}
