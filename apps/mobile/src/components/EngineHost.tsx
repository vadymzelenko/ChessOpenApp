import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentType,
  type Ref,
} from 'react';
import { View } from 'react-native';
import { WebView as RNWebView } from 'react-native-webview';

import engineJs from '@/assets/engine/engine_script.sfjs';
import engineWasm from '@/assets/engine/engine_binary.wasm';
import { engineBridge } from '@/services/engine';

/** The few WebView props used here (the library's own typings resolve to never with React 19). */
interface WebViewHandle {
  injectJavaScript: (script: string) => void;
}
interface EngineWebViewProps {
  ref?: Ref<WebViewHandle>;
  source: { html: string; baseUrl?: string };
  originWhitelist?: string[];
  javaScriptEnabled?: boolean;
  onLoadEnd?: () => void;
  onMessage?: (event: { nativeEvent: { data: string } }) => void;
}
const WebView = RNWebView as unknown as ComponentType<EngineWebViewProps>;

// The page creates the engine Worker from the script text and the WASM bytes
// it receives (Stockfish reads the WASM location from the worker URL's hash).
const HTML = `<!doctype html><html><body><script>
window.__boot = function (js, wasm) {
  try {
    var bin = Uint8Array.from(atob(wasm), function (c) { return c.charCodeAt(0); });
    var wasmUrl = URL.createObjectURL(new Blob([bin], { type: 'application/wasm' }));
    var jsUrl = URL.createObjectURL(new Blob([js], { type: 'text/javascript' }));
    var w = new Worker(jsUrl + '#' + encodeURIComponent(wasmUrl));
    w.onmessage = function (e) { window.ReactNativeWebView.postMessage(String(e.data)); };
    w.onerror = function (e) { window.ReactNativeWebView.postMessage('error ' + e.message); };
    window.__sf = w;
    window.ReactNativeWebView.postMessage('__ready');
  } catch (e) {
    window.ReactNativeWebView.postMessage('error ' + e);
  }
};
</script></body></html>`;

/**
 * Hidden WebView that runs Stockfish (WASM) for the native app. Rendered once
 * at the root; it starts only after something asks the engine for analysis.
 */
export function EngineHost() {
  const requested = useSyncExternalStore(
    engineBridge.subscribe,
    engineBridge.isRequested,
    engineBridge.isRequested,
  );
  const ref = useRef<WebViewHandle>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!requested || !loaded) return;
    let cancelled = false;
    void (async () => {
      const [js, wasm] = await Asset.loadAsync([engineJs, engineWasm]);
      const jsText = await new File(js!.localUri!).text();
      const wasmB64 = await new File(wasm!.localUri!).base64();
      if (cancelled) return;
      ref.current?.injectJavaScript(
        `window.__boot(${JSON.stringify(jsText)}, ${JSON.stringify(wasmB64)}); true;`,
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [requested, loaded]);

  useEffect(() => () => engineBridge.detach(), []);

  if (!requested) return null;
  return (
    <View style={{ width: 0, height: 0, position: 'absolute', opacity: 0 }} pointerEvents="none">
      <WebView
        ref={ref}
        source={{ html: HTML, baseUrl: 'https://localhost/' }}
        originWhitelist={['*']}
        javaScriptEnabled
        onLoadEnd={() => setLoaded(true)}
        onMessage={(e) => {
          const data = e.nativeEvent.data;
          if (data === '__ready') {
            engineBridge.attach((command) =>
              ref.current?.injectJavaScript(
                `window.__sf && window.__sf.postMessage(${JSON.stringify(command)}); true;`,
              ),
            );
          } else engineBridge.line(data);
        }}
      />
    </View>
  );
}
