import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';

let online = true;

function deriveOnline(state: NetInfoState): boolean {
  if (state.isConnected === false) return false;
  if (state.isInternetReachable === false) return false;
  return true;
}

export function getIsOnline(): boolean {
  return online;
}

export function subscribeNetworkStatus(listener: (isOnline: boolean) => void): () => void {
  const sub = NetInfo.addEventListener((state) => {
    online = deriveOnline(state);
    listener(online);
  });
  void NetInfo.fetch().then((state) => {
    online = deriveOnline(state);
    listener(online);
  });
  return () => sub();
}
