import { Navigate, Outlet } from '@tanstack/react-router';

export const settingsTabs = [
	{ to: '/settings/ui', label: 'UI' },
	{ to: '/settings/observability', label: 'Observability' }
] as const;

// The pages are tabs of the sidebar's Settings section, so the layout adds no menu of its own.
export function SettingsLayout() {
	return (
		<div className="settings-content">
			<Outlet />
		</div>
	);
}

/** `/settings` opens the first settings page the user can see. */
export function SettingsIndex() {
	return <Navigate to={settingsTabs[0].to} replace />;
}
