import { lazy, Suspense } from 'react';
import type { ComponentType } from 'react';
import { themeOption } from '../themes';
import { useThemeShell } from './ShellContext';
import type { ThemeSceneModule, ThemeSceneProps } from './ShellContext';

/**
 * Built-in scene registry. Every scene is a lazy, local module: there is no
 * remote theme installer and no script from a theme catalogue is executed.
 * Add a theme id to src/themes.ts and its module here in the same platform PR.
 */
export const sceneModules: Record<string, () => Promise<ThemeSceneModule>> = {
  // handheld: () => import('./handheld'),
  // heroine: () => import('./heroine'),
  // room: () => import('./room'),
};

const scenes = new Map<string, React.LazyExoticComponent<ComponentType<ThemeSceneProps>>>();

function MissingScene({ name }: { name: string }) {
  return <div className="theme-scene-missing" role="alert"><h2>这个主题还没有完成</h2><p>{name} 的场景模块尚未加入当前版本。你的分组、网址和组件数据没有改动。</p></div>;
}

export default function ThemeSceneHost({ id }: { id: string }) {
  const shell = useThemeShell();
  const theme = themeOption(id);
  if (!theme) return <MissingScene name={id} />;
  if (theme.layout === 'scene') {
    const load = sceneModules[id];
    if (!load) return <MissingScene name={theme.name} />;
    let Scene = scenes.get(id);
    if (!Scene) { Scene = lazy(load); scenes.set(id, Scene); }
    return <Suspense fallback={<div className="theme-scene-loading" role="status">正在准备 {theme.name}…</div>}><Scene data={shell.data} shell={shell} /></Suspense>;
  }
  // Classic and macOS remain owned by their existing, behavior-tested shells
  // during this foundation migration. They never pass through a scene loader.
  return null;
}
