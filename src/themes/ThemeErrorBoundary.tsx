import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import type { ThemeId } from '../types';

type Props = { id: ThemeId; onRecover: () => void; children: ReactNode };
type State = { failed: boolean };

/** A third-party scene cannot blank the host or wipe the saved theme choice. */
export default class ThemeErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };
  static getDerivedStateFromError(): State { return { failed: true }; }
  componentDidCatch(error: Error, info: ErrorInfo) { console.error(`[theme:${this.props.id}]`, error, info.componentStack); }
  componentDidUpdate(previous: Props) { if (previous.id !== this.props.id && this.state.failed) this.setState({ failed: false }); }
  render() {
    if (this.state.failed) return <div className="theme-scene-missing" role="alert"><h2>主题暂时无法显示</h2><p>你的导航数据仍然保留。可以返回柔光主题继续使用。</p><button className="button-primary" onClick={() => { this.setState({ failed: false }); this.props.onRecover(); }}><ArrowLeft size={16} />返回柔光主题</button></div>;
    return this.props.children;
  }
}
