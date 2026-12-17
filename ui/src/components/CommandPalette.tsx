import { useNavigate } from '@tanstack/react-router';
import { Modal } from 'antd';
import { CornerDownLeft, type LucideIcon, Search, Zap } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { type NavPage, searchMatches } from '@/components/navigation';

export type PaletteAction = {
	key: string;
	label: string;
	keywords?: string;
	icon?: LucideIcon;
	run: () => void;
};

type Entry = {
	key: string;
	label: string;
	context?: string;
	keywords?: string;
	group: string;
	icon?: LucideIcon;
	run: () => void;
};

// Typed queries show the best few; an empty query lists everything, grouped.
const MAX_RESULTS = 12;
const ACTIONS = 'Actions';

export const isMacPlatform =
	typeof navigator !== 'undefined' && /mac|iphone|ipad/i.test(navigator.userAgent);

/** The shortcut as shown to people, and as `aria-keyshortcuts` names it. */
export const paletteShortcut = isMacPlatform
	? { label: '⌘K', aria: 'Meta+K' }
	: { label: 'Ctrl K', aria: 'Control+K' };

/** Opens with Cmd+K on macOS and Ctrl+K elsewhere; lists pages and actions to jump to. */
export function CommandPalette(props: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	pages: readonly NavPage[];
	actions: readonly PaletteAction[];
}) {
	const { open, onOpenChange } = props;
	const navigate = useNavigate();
	const [query, setQuery] = useState('');
	const [index, setIndex] = useState(0);
	const input = useRef<HTMLInputElement>(null);
	const returnFocus = useRef<HTMLElement | null>(null);
	const listId = useId();

	useEffect(() => {
		const onKey = (event: KeyboardEvent) => {
			const modifier = isMacPlatform ? event.metaKey : event.ctrlKey;
			if (!modifier || event.altKey || event.shiftKey || event.key.toLowerCase() !== 'k') return;
			// Editors keep their own Cmd+K chords.
			if (event.target instanceof Element && event.target.closest('.monaco-editor')) return;
			event.preventDefault();
			event.stopPropagation();
			onOpenChange(!open);
		};
		window.addEventListener('keydown', onKey, true);
		return () => window.removeEventListener('keydown', onKey, true);
	}, [open, onOpenChange]);

	// A layout effect runs before the dialog's own effects move focus into it.
	useLayoutEffect(() => {
		if (open && document.activeElement instanceof HTMLElement) {
			returnFocus.current = document.activeElement;
		}
	}, [open]);

	const entries = useMemo<Entry[]>(
		() => [
			...props.pages.map(page => ({
				key: `${page.to} ${page.label}`,
				label: page.label,
				context: page.context,
				keywords: page.keywords,
				group: page.group,
				icon: page.icon,
				run: () => void navigate({ to: page.to })
			})),
			...props.actions.map(action => ({ ...action, context: 'Action', group: ACTIONS }))
		],
		[props.pages, props.actions, navigate]
	);
	const grouped = !query.trim();
	const results = grouped ? entries : searchMatches(entries, query).slice(0, MAX_RESULTS);
	const sections: { group?: string; entries: { entry: Entry; position: number }[] }[] = [];
	results.forEach((entry, position) => {
		const group = grouped ? entry.group : undefined;
		const last = sections.at(-1);
		if (last && last.group === group) last.entries.push({ entry, position });
		else sections.push({ group, entries: [{ entry, position }] });
	});
	const active = Math.min(index, results.length - 1);
	const optionId = (position: number) => `${listId}-option-${position}`;

	// Fades the list's lower edge while more results sit below it.
	const list = useRef<HTMLDivElement>(null);
	const [more, setMore] = useState(false);
	const measureMore = () => {
		const element = list.current;
		if (element) setMore(element.scrollTop + element.clientHeight < element.scrollHeight - 1);
	};

	// biome-ignore lint/correctness/useExhaustiveDependencies: scroll only when the active row changes.
	useEffect(() => {
		if (open && active >= 0) {
			document.getElementById(optionId(active))?.scrollIntoView({ block: 'nearest' });
		}
	}, [open, active]);
	// biome-ignore lint/correctness/useExhaustiveDependencies: re-measure when the results change.
	useEffect(measureMore, [open, results.length, query]);

	// The page scrolls on the root element, which the dialog's own body lock does not cover.
	useEffect(() => {
		if (!open) return;
		const root = document.documentElement;
		const overflow = root.style.overflowY;
		root.style.overflowY = 'hidden';
		return () => {
			root.style.overflowY = overflow;
		};
	}, [open]);

	const pick = (entry: Entry | undefined) => {
		if (!entry) return;
		onOpenChange(false);
		entry.run();
	};

	return (
		<Modal
			open={open}
			onCancel={() => onOpenChange(false)}
			afterOpenChange={visible => {
				if (visible) {
					measureMore();
					return input.current?.focus();
				}
				setQuery('');
				setIndex(0);
				returnFocus.current?.focus();
			}}
			title="Search"
			footer={null}
			closable={false}
			width={560}
			className="command-palette"
			rootClassName="command-palette-root"
			styles={{ header: { display: 'none' } }}
			focusTriggerAfterClose={false}
			destroyOnHidden
		>
			<div className="command-palette-field">
				<Search size={17} aria-hidden="true" />
				<input
					ref={input}
					type="text"
					role="combobox"
					aria-expanded="true"
					aria-controls={listId}
					aria-autocomplete="list"
					aria-activedescendant={active >= 0 ? optionId(active) : undefined}
					aria-label="Search pages and actions"
					placeholder="Search pages and actions"
					spellCheck={false}
					autoComplete="off"
					value={query}
					onChange={event => {
						setQuery(event.target.value);
						setIndex(0);
						list.current?.scrollTo({ top: 0 });
					}}
					onKeyDown={event => {
						if (event.nativeEvent.isComposing || event.keyCode === 229) return;
						if (event.key === 'ArrowDown') setIndex((active + 1) % Math.max(results.length, 1));
						else if (event.key === 'ArrowUp') {
							setIndex((active - 1 + results.length) % Math.max(results.length, 1));
						} else if (event.key === 'Home') setIndex(0);
						else if (event.key === 'End') setIndex(results.length - 1);
						else if (event.key === 'Enter') pick(results[active]);
						else return;
						event.preventDefault();
					}}
				/>
				<kbd className="command-palette-kbd">Esc</kbd>
			</div>
			<div
				ref={list}
				id={listId}
				role="listbox"
				aria-label="Results"
				className={more ? 'command-palette-list command-palette-more' : 'command-palette-list'}
				onScroll={measureMore}
			>
				{sections.map(section => {
					const options = section.entries.map(({ entry, position }) => {
						const Icon = entry.icon;
						const context = grouped ? contextUnder(entry) : entry.context;
						return (
							// biome-ignore lint/a11y/useKeyWithClickEvents: the combobox input handles keys.
							<div
								key={entry.key}
								id={optionId(position)}
								role="option"
								tabIndex={-1}
								aria-selected={position === active}
								className="command-palette-option"
								onMouseMove={() => setIndex(position)}
								onMouseDown={event => event.preventDefault()}
								onClick={() => pick(entry)}
							>
								{!section.group && (
									<span className="command-palette-icon" aria-hidden="true">
										{Icon && <Icon size={16} />}
									</span>
								)}
								<span className="command-palette-text">
									<span className="command-palette-label">{entry.label}</span>
									{context && <span className="command-palette-context">{context}</span>}
								</span>
								{position === active && (
									<CornerDownLeft className="command-palette-enter" size={14} aria-hidden="true" />
								)}
							</div>
						);
					});
					if (!section.group) return options;
					// A group shows its icon once in the heading, not on every row.
					const GroupIcon = section.group === ACTIONS ? Zap : section.entries[0]?.entry.icon;
					return (
						// biome-ignore lint/a11y/useSemanticElements: a group of listbox options, not form fields.
						<div key={section.group} role="group" aria-label={section.group}>
							<div className="command-palette-group" aria-hidden="true">
								{GroupIcon && <GroupIcon size={13} />}
								{section.group}
							</div>
							{options}
						</div>
					);
				})}
			</div>
			{results.length === 0 && (
				<div className="command-palette-empty" role="status">
					<p>No pages or actions match.</p>
					<p className="command-palette-hint">
						Try a page name such as LLM Models, Logs or Policies.
					</p>
				</div>
			)}
		</Modal>
	);
}

// Under its group heading, an entry's context drops the part the heading already says.
function contextUnder(entry: Entry) {
	const context = entry.context ?? '';
	if (context === entry.group || entry.group === ACTIONS) return '';
	const prefix = `${entry.group} › `;
	return context.startsWith(prefix) ? context.slice(prefix.length) : context;
}
