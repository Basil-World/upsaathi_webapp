/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as access from "../access.js";
import type * as account from "../account.js";
import type * as alertRules from "../alertRules.js";
import type * as alerts from "../alerts.js";
import type * as audio from "../audio.js";
import type * as auth from "../auth.js";
import type * as childProfile from "../childProfile.js";
import type * as cleanup from "../cleanup.js";
import type * as clips from "../clips.js";
import type * as codes from "../codes.js";
import type * as crons from "../crons.js";
import type * as deviceBundle from "../deviceBundle.js";
import type * as health from "../health.js";
import type * as heartbeats from "../heartbeats.js";
import type * as http from "../http.js";
import type * as language from "../language.js";
import type * as location from "../location.js";
import type * as phrases from "../phrases.js";
import type * as play from "../play.js";
import type * as privacyVersion from "../privacyVersion.js";
import type * as push from "../push.js";
import type * as pushNode from "../pushNode.js";
import type * as reminders from "../reminders.js";
import type * as reports from "../reports.js";
import type * as signCamera from "../signCamera.js";
import type * as signCameraNode from "../signCameraNode.js";
import type * as signClassifier from "../signClassifier.js";
import type * as signTemplates from "../signTemplates.js";
import type * as signs from "../signs.js";
import type * as speaker from "../speaker.js";
import type * as speech from "../speech.js";
import type * as stories from "../stories.js";
import type * as storyData from "../storyData.js";
import type * as teddies from "../teddies.js";
import type * as teddyId from "../teddyId.js";
import type * as teddyLanguage from "../teddyLanguage.js";
import type * as users from "../users.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  access: typeof access;
  account: typeof account;
  alertRules: typeof alertRules;
  alerts: typeof alerts;
  audio: typeof audio;
  auth: typeof auth;
  childProfile: typeof childProfile;
  cleanup: typeof cleanup;
  clips: typeof clips;
  codes: typeof codes;
  crons: typeof crons;
  deviceBundle: typeof deviceBundle;
  health: typeof health;
  heartbeats: typeof heartbeats;
  http: typeof http;
  language: typeof language;
  location: typeof location;
  phrases: typeof phrases;
  play: typeof play;
  privacyVersion: typeof privacyVersion;
  push: typeof push;
  pushNode: typeof pushNode;
  reminders: typeof reminders;
  reports: typeof reports;
  signCamera: typeof signCamera;
  signCameraNode: typeof signCameraNode;
  signClassifier: typeof signClassifier;
  signTemplates: typeof signTemplates;
  signs: typeof signs;
  speaker: typeof speaker;
  speech: typeof speech;
  stories: typeof stories;
  storyData: typeof storyData;
  teddies: typeof teddies;
  teddyId: typeof teddyId;
  teddyLanguage: typeof teddyLanguage;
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

export declare const components: {
  auth: import("@convex-dev/auth/_generated/component.js").ComponentApi<"auth">;
  authGoogle: import("@convex-dev/auth/components/google/_generated/component.js").ComponentApi<"authGoogle">;
};
