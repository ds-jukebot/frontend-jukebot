import { WSServerMessage } from "@ds-jukebot/types";
import EventEmitter from "events";

export default class WSService {
  static wsEvents = new EventEmitter();

  static async handle(rawMessage: string) {
    try {
      const data = JSON.parse(rawMessage.toString()) as WSServerMessage;
      switch (data.type) {
        case "update_vc":
          return this.wsEvents.emit("update_vc", data.payload.channelId);
        case "music_added":
          return this.wsEvents.emit("music_added", data.payload.music);
        case "music_removed":
          return this.wsEvents.emit("music_removed", data.payload.music);
        case "music_updated":
          return this.wsEvents.emit("music_updated", data.payload.music);
        case "queue_updated":
          return this.wsEvents.emit(
            "queue_updated",
            data.payload.current_music,
            data.payload.queue,
          );
        case "pause_state_updated":
          return this.wsEvents.emit("pause_state_updated", data.payload.pause);
        case "audio_effect_updated":
          return this.wsEvents.emit(
            "audio_effect_updated",
            data.payload.effect,
          );
        case "reaction_received":
          return this.wsEvents.emit("reaction_received", data.payload);
        case "playlists_updated":
          return this.wsEvents.emit(
            "playlists_updated",
            data.payload.playlists,
          );
        case "audio_effect_updated":
          return this.wsEvents.emit(
            "audio_effect_updated",
            data.payload.effect,
          );
        case "reaction_received":
          return this.wsEvents.emit("reaction_received", data.payload);
        case "playlists_updated":
          return this.wsEvents.emit(
            "playlists_updated",
            data.payload.playlists,
          );
        case "error":
          return this.wsEvents.emit("ws_error", data.payload);
      }
    } catch (err) {
      console.error(err);
    }
  }
}
