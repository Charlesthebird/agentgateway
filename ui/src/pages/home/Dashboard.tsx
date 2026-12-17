import { Link } from '@tanstack/react-router';
import { Button } from 'antd';
import { ArrowRight, Rocket } from 'lucide-react';
import { type ReactNode, useId } from 'react';

import { ConfigWarningsBanner } from '@/components/ConfigWarnings';
import { navIcons } from '@/components/navigation';
import type { ConfigWarning } from '@/config';

type LinkTarget = { to: string; hash?: string; search?: Record<string, string> };

/** The card's main action: a goal or setup button, or a page link. Its hit area covers the card. */
export type CardAction = { label: string; disabled?: boolean } & (
	| { onClick: () => void }
	| LinkTarget
);

export type SurfaceCardProps = {
	section: 'models' | 'mcp-servers' | 'routing';
	label: string;
	/** The section's own page, where the title links. */
	to: string;
	state: 'off' | 'empty' | 'ready';
	count?: number;
	/** The list is forbidden, so the count is unknown. */
	hidden?: boolean;
	unit?: [string, string];
	details?: Array<string | undefined>;
	description: string;
	setupText?: string;
	action?: CardAction;
	settings?: ReactNode;
	/** The ready card lists these rows instead of its count. */
	list?: SurfaceList;
};

export type SurfaceList = {
	columns: Array<{ title: string; width?: string }>;
	rows: SurfaceRow[];
	/** The page with every row, when it isn't `to`. */
	to?: string;
};

/** One item: its cells, name first, and the page that opens it. */
export type SurfaceRow = {
	key: string;
	link: LinkTarget;
	cells: Array<{ content: ReactNode; title?: string }>;
};

const LIST_ROWS = 6;

/**
 * One gateway surface, named and drawn like its sidebar entry. Every state fills the same rows
 * (head, metric, status, footer action), so they line up across cards.
 */
export function SurfaceCard(props: SurfaceCardProps) {
	const Icon = navIcons[props.section];
	const titleId = useId();
	const off = props.state === 'off';
	const action =
		props.state === 'ready' ? { label: `View ${props.label}`, to: props.to } : props.action;
	const list = props.state === 'ready' && !props.hidden && props.list?.rows.length && props.list;
	const head = (
		<div className="dash-card-head">
			<span className="dash-card-icon" aria-hidden="true">
				<Icon size={16} />
			</span>
			<h3 id={titleId}>{props.label}</h3>
			{props.settings ? <span className="dash-card-settings">{props.settings}</span> : null}
			{off ? <span className="dash-card-badge">Off</span> : null}
		</div>
	);
	if (list) {
		const total = list.rows.length;
		return (
			<article className="dash-card has-list" aria-labelledby={titleId}>
				{head}
				<SurfaceTable label={props.label} list={list} />
				<div className="dash-card-foot">
					<Link className="dash-card-action" to={list.to ?? props.to}>
						{total > LIST_ROWS
							? `View all ${total} ${props.unit?.[1] ?? props.label.toLowerCase()}`
							: `View ${props.label}`}
						<ArrowRight size={14} aria-hidden="true" />
					</Link>
				</div>
			</article>
		);
	}
	// No rows to list: a centred empty state with one way forward.
	const plural = props.unit?.[1] ?? props.label.toLowerCase();
	const [title, body] = off
		? [`${props.label} is off`, props.description]
		: props.hidden
			? [`${props.label} hidden`, `You don't have access to see these ${plural}.`]
			: props.state === 'empty'
				? [`No ${plural} yet`, props.setupText ?? props.description]
				: [`No ${plural} to list`, props.details?.filter(Boolean).join(' · ') || props.description];
	return (
		<article
			className={`dash-card dash-card-empty${off ? ' is-off' : ''}${props.state === 'empty' ? ' needs-setup' : ''}`}
			aria-labelledby={titleId}
		>
			{head}
			<div className="dash-empty">
				<span className="dash-empty-icon" aria-hidden="true">
					<Icon size={22} />
				</span>
				<p className="dash-empty-title">{title}</p>
				<p className="dash-empty-body">{body}</p>
				{action && !props.hidden ? <CardActionControl action={action} /> : null}
			</div>
		</article>
	);
}

function CardActionControl(props: { action: CardAction }) {
	const { action } = props;
	const content = (
		<>
			{action.label}
			<ArrowRight size={14} aria-hidden="true" />
		</>
	);
	if ('onClick' in action) {
		return (
			<button
				type="button"
				className="dash-card-hit dash-card-action"
				disabled={action.disabled}
				onClick={action.onClick}
			>
				{content}
			</button>
		);
	}
	return (
		<Link
			className="dash-card-hit dash-card-action"
			to={action.to}
			hash={action.hash}
			search={action.search}
		>
			{content}
		</Link>
	);
}

/** The first rows of a list, read-only; each row links to its item, as a table row link does. */
function SurfaceTable(props: { label: string; list: SurfaceList }) {
	const { columns, rows } = props.list;
	return (
		<div className="table-wrap dash-card-table">
			<table className="dash-table" aria-label={props.label}>
				<colgroup>
					{columns.map(column => (
						<col key={column.title} style={column.width ? { width: column.width } : undefined} />
					))}
				</colgroup>
				<thead>
					<tr>
						{columns.map(column => (
							<th key={column.title} scope="col">
								{column.title}
							</th>
						))}
					</tr>
				</thead>
				<tbody>
					{rows.slice(0, LIST_ROWS).map(row => {
						const [name, ...cells] = row.cells;
						return (
							<tr className="linked" key={row.key}>
								<td title={name?.title}>
									{/* Its hit area covers the row, so the whole row opens it. */}
									<Link
										className="dash-row-link"
										to={row.link.to}
										hash={row.link.hash}
										search={row.link.search}
									>
										{name?.content}
									</Link>
								</td>
								{cells.map((cell, index) => (
									<td key={columns[index + 1]?.title ?? index} title={cell.title}>
										{cell.content}
									</td>
								))}
							</tr>
						);
					})}
				</tbody>
			</table>
		</div>
	);
}

/** Placeholder cards at the list cards' size, so nothing moves when the config arrives. */
export function SurfaceCardSkeletons() {
	return (
		<section
			className="dash-cards dash-surface-lists"
			aria-busy="true"
			aria-label="Loading gateway surfaces"
		>
			{[0, 1, 2].map(index => (
				<div key={index} className="dash-card has-list skeleton">
					<span className="dash-card-head">
						<span className="dash-card-icon" />
						<span className="skeleton-line short" />
					</span>
					<span className="dash-card-table">
						{[0, 1, 2, 3].map(line => (
							<span key={line} className="skeleton-line" />
						))}
					</span>
					<span className="dash-card-foot">
						<span className="skeleton-line short" />
					</span>
				</div>
			))}
		</section>
	);
}

export type DashboardWarning = ConfigWarning & { action?: ReactNode };

export function WarningSummary(props: { warnings: DashboardWarning[] }) {
	return <ConfigWarningsBanner warnings={props.warnings} />;
}

/** First run: one button to start with, the other surfaces as quieter links. */
export function FirstRunHero(props: {
	title: string;
	description: string;
	cards: SurfaceCardProps[];
	footer?: ReactNode;
}) {
	const starts = props.cards.flatMap(card =>
		card.action && 'onClick' in card.action ? [{ card, action: card.action }] : []
	);
	const [first, ...rest] = starts;
	return (
		<section className="dash-hero" aria-labelledby="dash-hero-title">
			<span className="dash-hero-icon" aria-hidden="true">
				<Rocket size={26} />
			</span>
			<h2 id="dash-hero-title">{props.title}</h2>
			<p>{props.description}</p>
			{first ? (
				<Button
					type="primary"
					size="large"
					disabled={first.action.disabled}
					onClick={first.action.onClick}
				>
					{first.action.label}
				</Button>
			) : null}
			{rest.length ? (
				<div className="dash-hero-more">
					{rest.map(({ card, action }) => {
						const Icon = navIcons[card.section];
						return (
							<Button
								key={card.section}
								type="text"
								icon={<Icon size={16} />}
								disabled={action.disabled}
								onClick={action.onClick}
							>
								{action.label}
							</Button>
						);
					})}
				</div>
			) : null}
			{props.footer}
		</section>
	);
}
