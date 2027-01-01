// **إذنُ الموقع في المتصفّح** — يُسأل بأوّل قراءة، و«لا» الصريحةُ وحدَها رفض: ما تأخّر أو تعذّر ليس منعاً.

type State = 'granted' | 'denied' | 'prompt';

export interface PermissionStatus {
  location: State;
  coarseLocation: State;
}

const both = (state: State): PermissionStatus => ({ location: state, coarseLocation: state });

export const Geolocation = {
  async checkPermissions(): Promise<PermissionStatus> {
    try {
      return both((await navigator.permissions.query({ name: 'geolocation' })).state);
    } catch {
      return both('prompt');
    }
  },
  requestPermissions(): Promise<PermissionStatus> {
    return new Promise((resolve) => {
      if (!navigator.geolocation) return resolve(both('denied'));
      navigator.geolocation.getCurrentPosition(
        () => resolve(both('granted')),
        (error) => resolve(both(error.code === 1 ? 'denied' : 'granted')),
        { enableHighAccuracy: true, maximumAge: 30_000, timeout: 15_000 },
      );
    });
  },
};
