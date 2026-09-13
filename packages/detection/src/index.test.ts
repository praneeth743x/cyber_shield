import test from "node:test"; import assert from "node:assert/strict"; import {detect} from "./index.js";
test("flags phishing",()=>assert.equal(detect({url:"https://demo-phish.test/login"}).category,"PHISHING"));
test("flags redirects",()=>assert.equal(detect({url:"https://safe.test",redirectCount:3}).category,"UNAUTHORIZED_REDIRECT"));
