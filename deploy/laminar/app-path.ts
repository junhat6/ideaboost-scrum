// The paths the deployment's entry (entry.ts) hands to the app first, without asking ASSETS.
// /relay is the sheet relay's door (apps/api/src/school/daily/sheet.ts): a POST that must reach the
// app with its body unread (ASSETS.fetch reads it, and the app then failed with "Body has already
// been used"). Kept free of imports so the api tests can check it.
export const APP_PATH = /^\/(?:api|bot|mcp|auth|oauth|relay|\.well-known)(?:\/|$)|^\/wiki$/;
