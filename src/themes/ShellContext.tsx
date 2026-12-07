import { createContext, useContext } from 'react';
import type { CSSProperties, ComponentType, ReactNode, RefObject } from 'react';
import type { AppData, Group, LinkHealth, LinkItem, ServiceStatus, ThemeAtmosphere, ThemeId, WallpaperItem, WidgetInstance, WidgetSize, WidgetType } from '../types';
import type { NetworkMode, NetworkPreference } from '../network';
import type { ThemeOption } from '../themes';

export type ManageTarget = { tab: 'links' | 'groups' | 'preferences' | 'music'; groupId?: string; editLinkId?: string; editGroupId?: string };

/**
 * The host owns data, saving and global overlays. Scene themes consume this
 * bridge rather than rebuilding link opening, widget persistence or settings.
 */
export type ThemeShellContext = {
  data: AppData;
  selected: string;
  zen: boolean;
  mobileOpen: boolean;
  networkMode: NetworkMode;
  networkPreference: NetworkPreference;
  detectedNetwork: NetworkMode;
  statuses: ServiceStatus;
  statusesReady: boolean;
  health: LinkHealth;
  healthReady: boolean;
  healthUpdatedAt: string;
  libraryOpen: boolean;
  themeOpen: boolean;
  launchpadOpen: boolean;
  dockSettingsOpen: boolean;
  fontOpen: boolean;
  networkOpen: boolean;
  savedAt: string | null;
  saveFailed: boolean;
  conflict: boolean;
  wallpapers: WallpaperItem[];
  networkControlRef: RefObject<HTMLDivElement | null>;
  themeControlRef: RefObject<HTMLDivElement | null>;
  fontControlRef: RefObject<HTMLDivElement | null>;
  searchNode: ReactNode;
  helpNode: ReactNode;
  toastNode: ReactNode;
  petNode: ReactNode;
  manage: ManageTarget | null;
  onSelect: (id: string) => void;
  onNavigate: (id: string) => void;
  onMode: (mode: 'workspace' | 'minimal') => void;
  onZen: () => void;
  onMobile: (open: boolean) => void;
  onLibrary: (open: boolean) => void;
  onTheme: (open: boolean) => void;
  onLaunchpad: (open: boolean) => void;
  onDockSettings: (open: boolean) => void;
  onFont: (open: boolean) => void;
  onNetwork: (open: boolean) => void;
  onNetworkPreference: (preference: NetworkPreference) => void;
  onManage: (target: ManageTarget | null) => void;
  onSave: (data: AppData) => void;
  onOpen: () => void;
  onToast: (message: string) => void;
  onEditLink: (link: LinkItem) => void;
  onDeleteLink: (link: LinkItem) => void;
  onResizeLink: (link: LinkItem, size: WidgetSize) => void;
  onToggleFavorite: (link: LinkItem) => void;
  onTogglePinned: (link: LinkItem) => void;
  onEditGroup: (group: Group) => void;
  onAddWidget: (type: WidgetType) => void;
  renderWidget: (widget: WidgetInstance) => ReactNode;
  onRefreshHealth: () => void;
  onChangeAccent: (color?: string) => void;
  onChangePaint: (key: 'background' | 'text', color?: string) => void;
  onResetPaint: () => void;
  onChangeAtmosphere: (atmosphere: ThemeAtmosphere) => void;
  onUploadWallpaper: (file: File) => Promise<void>;
  onSelectWallpaper: (id: string) => void;
  onDeleteWallpaper: (id: string) => Promise<void>;
  onResetWallpaper: () => void;
  onChangeFont: (scale: number) => void;
  onToggleAppearance: () => void;
  onSetAppearance: (appearance: 'light' | 'dark') => void;
  onReadConflict: () => void;
  onOpenSearch: () => void;
};

const ShellContext = createContext<ThemeShellContext | null>(null);
export const ThemeShellProvider = ShellContext.Provider;

export function useThemeShell(): ThemeShellContext {
  const value = useContext(ShellContext);
  if (!value) throw new Error('A theme shell must be rendered by ThemeShellProvider');
  return value;
}

export type ThemeSceneProps = {
  data: AppData;
  shell: ThemeShellContext;
};

export type ThemeSceneModule = {
  default: ComponentType<ThemeSceneProps>;
};

/** A lightweight preview never mounts a live dashboard or loads remote code. */
export function ThemePreview({ theme, large = false }: { theme: ThemeOption; large?: boolean }) {
  return <span className={`theme-preview theme-preview-${theme.preview || theme.skin} ${large ? 'is-large' : ''}`} aria-hidden="true">
    {theme.skin === 'macos' ? <><i className="theme-mac-window" /><i className="theme-mac-dock" /></> : <><i /><i /><i /></>}
  </span>;
}

export function themeCssVars(theme: ThemeOption): CSSProperties {
  return { '--theme-preview-1': theme.colors[0], '--theme-preview-2': theme.colors[1], '--theme-preview-3': theme.colors[2] } as CSSProperties;
}

export type { ThemeId };
