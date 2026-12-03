import type { Emitter } from "mitt";
import mitt from "mitt";
type Events = {
  openPanel: string;
  tagOnClick: string;
  logoChange: boolean;
  tagViewsChange: string;
  changLayoutRoute: string;
  tagViewsShowModel: string;
};
export const emitter: Emitter<Events> = mitt<Events>();
