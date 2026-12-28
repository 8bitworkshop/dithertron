import { t } from "tap";
import { stripExtension } from "../../src/common/util.js";

t.test("stripExtension removes only the last extension", async t => {
  t.equal(stripExtension("photo.png"), "photo");
  t.equal(stripExtension("my.photo.jpg"), "my.photo");
  t.equal(stripExtension("Screen Shot 2024-01-01 at 12.30.45.png"), "Screen Shot 2024-01-01 at 12.30.45");
  t.end();
});

t.test("stripExtension keeps similar dotted names distinct", async t => {
  t.not(stripExtension("photo.v1.jpg"), stripExtension("photo.v2.jpg"));
  t.equal(stripExtension("photo.v2.jpg"), "photo.v2");
  t.end();
});

t.test("stripExtension handles names without a base or extension", async t => {
  t.equal(stripExtension("noext"), "noext");
  t.equal(stripExtension(".png"), "image");
  t.equal(stripExtension(""), "image");
  t.end();
});
