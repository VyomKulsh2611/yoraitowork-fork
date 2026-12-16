import { afterAll, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

const ownedDom = typeof window === "undefined";
if (ownedDom) GlobalRegistrator.register({ url: "http://localhost/" });
afterAll(async () => {
  if (ownedDom) await GlobalRegistrator.unregister();
});

const { CLOUD_SETTINGS_TABS, getCloudSettingsTabs } = await import("../src/react-app/domains/settings/shell/settings-page");

test("YoraitoWork lists no OpenWork Cloud settings; OpenWork keeps Account and Usage", () => {
  expect(getCloudSettingsTabs(true)).toEqual([]);
  expect(getCloudSettingsTabs(false)).toEqual(CLOUD_SETTINGS_TABS);
  expect(CLOUD_SETTINGS_TABS).toEqual(["cloud-account", "usage"]);
});
