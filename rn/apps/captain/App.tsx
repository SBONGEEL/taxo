import { StatusBar } from 'expo-status-bar';
import { BuildScreen } from '@taxo/ui';

export default function App() {
  return (
    <>
      <BuildScreen app="captain" />
      <StatusBar style="auto" />
    </>
  );
}
