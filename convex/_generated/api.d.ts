/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as alerts from "../alerts.js";
import type * as health from "../health.js";
import type * as heartbeats from "../heartbeats.js";
import type * as http from "../http.js";
import type * as journals from "../journals.js";
import type * as reminders from "../reminders.js";
import type * as routines from "../routines.js";
import type * as signCamera from "../signCamera.js";
import type * as signCameraNode from "../signCameraNode.js";
import type * as signTemplates from "../signTemplates.js";
import type * as signs from "../signs.js";
import type * as speaker from "../speaker.js";
import type * as users from "../users.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  alerts: typeof alerts;
  health: typeof health;
  heartbeats: typeof heartbeats;
  http: typeof http;
  journals: typeof journals;
  reminders: typeof reminders;
  routines: typeof routines;
  signCamera: typeof signCamera;
  signCameraNode: typeof signCameraNode;
  signTemplates: typeof signTemplates;
  signs: typeof signs;
  speaker: typeof speaker;
  users: typeof users;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
