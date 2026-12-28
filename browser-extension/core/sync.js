import { BROADCAST_CHANNEL } from './constants.js';

export function announce(message) {
  try {
    const channel = new BroadcastChannel(BROADCAST_CHANNEL);
    channel.postMessage(message);
    channel.close();
  } catch {
    // Sin BroadcastChannel la sincronización entre pestañas simplemente no ocurre.
  }
}

export function onAnnounce(callback) {
  let channel;
  try {
    channel = new BroadcastChannel(BROADCAST_CHANNEL);
    channel.addEventListener('message', (event) => {
      if (event.data && typeof event.data === 'object') callback(event.data);
    });
  } catch {
    return () => {};
  }
  return () => channel.close();
}
