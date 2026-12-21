
import { EventEmitter } from "events";

export const matchEvents = new EventEmitter();

// Allow multiple WebSocket listeners.
matchEvents.setMaxListeners(0);
