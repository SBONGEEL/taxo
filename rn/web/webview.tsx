// **نافذةُ اللعبة في المتصفّح** — مقابلُ `react-native-webview` بما يستعمله `DriveGame` وحدَه: صفحةٌ محزومة، ورسائلُها، وأمرٌ يُحقن فيها.

import { type Ref, createElement, useEffect, useImperativeHandle, useRef } from 'react';

export interface WebViewMessageEvent {
  nativeEvent: { data: string };
}
interface Props {
  ref?: Ref<WebView>;
  source: { html: string };
  onMessage?: (event: WebViewMessageEvent) => void;
  onError?: () => void;
  [more: string]: unknown;
}
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export interface WebView<P = object> {
  injectJavaScript(script: string): void;
}

const BRIDGE = '<script>window.ReactNativeWebView={postMessage:function(d){parent.postMessage({taxoGame:d},"*")}}</script>';

export function WebView<P = object>({ ref, source, onMessage }: Props & { kind?: P }) {
  const frame = useRef<HTMLIFrameElement | null>(null);
  const heard = useRef(onMessage);
  heard.current = onMessage;
  useImperativeHandle(ref, () => ({
    injectJavaScript(script: string) {
      const view = frame.current?.contentWindow as unknown as { eval(code: string): unknown } | null;
      try {
        view?.eval(script);
      } catch {
        // الصفحةُ لم تكتمل
      }
    },
  }));
  useEffect(() => {
    const hear = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow || typeof event.data?.taxoGame !== 'string') return;
      heard.current?.({ nativeEvent: { data: event.data.taxoGame } });
    };
    window.addEventListener('message', hear);
    return () => window.removeEventListener('message', hear);
  }, []);
  const html = source.html.includes('<head>') ? source.html.replace('<head>', `<head>${BRIDGE}`) : BRIDGE + source.html;
  return createElement('iframe', { ref: frame, srcDoc: html, allow: 'autoplay; fullscreen; accelerometer; gyroscope', style: { border: 0, width: '100%', height: '100%', flex: 1, background: 'transparent' } });
}
export default WebView;
