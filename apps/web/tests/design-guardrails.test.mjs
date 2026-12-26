import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import ts from "typescript";

const app = new URL("../app/", import.meta.url).pathname.replace(/^\/(?:[A-Za-z]:)/, (value) => value.slice(1));
const targets = { colors: 40, sizes: 6, weights: 3, radii: 3, shadows: 1, breakpoints: 3 };

function files(dir, extension) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? files(path, extension) : entry.name.endsWith(extension) ? [path] : [];
  });
}

// The public landing route has its own Jost type system. Supervisie rules
// cover globals.css and the imported app styles,.
const cssFiles = [join(app, "globals.css"), ...files(join(app, "styles"), ".css")];
const css = cssFiles.map((file) => readFileSync(file, "utf8")).join("\n");
const tsx = files(app, ".tsx").map((file) => readFileSync(file, "utf8")).join("\n");
const tokens = readFileSync(join(app, "styles", "tokens.css"), "utf8");
const matches = (value, pattern) => [...value.matchAll(pattern)].length;
const values = (value, pattern) => new Set([...value.matchAll(pattern)].map((match) => match[1].toLowerCase()));
const defined = new Set([...css.matchAll(/(^|[;{\s])(--[\w-]+)\s*:/gm)].map((match) => match[2]));
const used = new Set([...`${css}\n${tsx}`.matchAll(/var\(\s*(--[\w-]+)/g)].map((match) => match[1]));
const runtimeProperties = new Set(["--font-geist-mono", "--font-hind", "--font-jost", "--markup-tone", "--pin-inverse-scale"]);
const undefinedProperties = [...used].filter((name) => !defined.has(name) && !runtimeProperties.has(name)).sort();
const invalidWeights = [...css.matchAll(/font-weight\s*:\s*(\d{3})(?!\d)/g)].filter((match) => ![400, 600, 700].includes(Number(match[1]))).length;
const inlineColours = matches(tsx, /style\s*=\s*\{\{[^}]*?(?:color|backgroundColor|borderColor)\s*:/gs);
const photoScrim = "linear-gradient(transparent, rgba(16,36,42,.86))";
const gradients = matches(css.replace(photoScrim, ""), /(?:linear|radial)-gradient\s*\(/g);
const blurs = matches(css, /(?:-webkit-)?backdrop-filter\s*:/g);
const metric = {
  colors: values(tokens, /(#[0-9a-fA-F]{3,8})\b/g).size,
  sizes: values(tokens, /--text-[\w-]+:\s*(\d+)px\s*;/g).size,
  weights: values(tokens, /--weight-[\w-]+:\s*(\d+)\s*;/g).size,
  radii: values(tokens, /--radius-[\w-]+:\s*(\d+)px\s*;/g).size,
  shadows: values(tokens, /--shadow-overlay:\s*([^;]+);/g).size,
  breakpoints: values(css, /@media[^\{]*?(?:min|max)-width\s*:\s*(\d+)px/g).size,
};

if (process.argv.includes("--print-baseline")) {
  console.log(JSON.stringify({ ...metric, gradients, blurs, invalidWeights, inlineColours, undefinedProperties }, null, 2));
  process.exit(0);
}

for (const [name, limit] of Object.entries(targets)) {
  test(`${name} stays within its design target`, () => {
    assert.ok(metric[name] <= limit, `${name}: ${metric[name]} exceeds target ${limit}`);
  });
}

test("a page of the app opens at its top at once, without sliding", () => {
  assert.equal(matches(css, /scroll-behavior\s*:\s*smooth/g), 0);
  assert.equal(matches(tsx, /scroll-smooth|scrollTo\([^)]*smooth/g), 0);
});

test("a button that opens a file can be reached with the keyboard", () => {
  assert.deepEqual(tsx.match(/<label[^>]*ui-button[^>]*>(?:(?!<\/label>)[^\n])*type="file"[^>]*? hidden\b/g) ?? [], []);
});

test("the app CSS uses no gradient", () => {
  assert.equal(matches(css, /(?:linear|radial)-gradient\s*\(/g), 0);
  assert.equal(gradients, 0);
});

test("no box has a thick coloured stripe on one side; a stamp or a word gives the status", () => {
  assert.deepEqual([...css.matchAll(/border-(?:left|right|top|bottom|inline-start|inline-end|block-start|block-end)\s*:\s*(?:[3-9]|\d\d)px(?![^;}]*transparent)[^;}]*/g)].map((match) => match[0]), []);
});

test("app CSS has no blur or unsupported font weight", () => {
  assert.equal(blurs, 0);
  assert.equal(invalidWeights, 0);
});

test("TSX has no inline colours and every custom property is defined", () => {
  assert.equal(inlineColours, 0);
  assert.deepEqual(undefinedProperties, []);
});

// Every standard button with its first English words, its look and whether it has an icon of its own.
const buttons = files(app, ".tsx").flatMap((file) => {
  const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found = [];
  const visit = (node) => {
    if (ts.isJsxElement(node) && ["button", "label", "a", "Link"].includes(node.openingElement.tagName.getText(source))) {
      const className = node.openingElement.attributes.properties.find((item) => item.name?.getText(source) === "className")?.getText(source) ?? "";
      if (/ui-button--/.test(className)) {
        let icon = "";
        let label = "";
        const look = (child) => {
          const name = (ts.isJsxSelfClosingElement(child) || ts.isJsxOpeningElement(child)) ? child.tagName.getText(source) : "";
          if (/^[A-Z]/.test(name) && name !== "Loader2" || ts.isIdentifier(child) && /icons?$/i.test(child.text)) icon ||= name || child.text;
          if (!label && ts.isCallExpression(child) && child.expression.getText(source) === "text" && /^["`]/.test(child.arguments[0]?.getText(source) ?? "")) label = child.arguments[0].getText(source).slice(1, -1);
          ts.forEachChild(child, look);
        };
        node.children.forEach(look);
        const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
        if (label) found.push({ at: `${file.slice(app.length)}:${line}`, label, icon, look: /ui-button--(primary|secondary|quiet|danger)/.exec(className)?.[1] });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
});

test("every button with words has an icon", () => {
  // Choices, not actions: a period, a kind of account, the first photo of an empty day.
  const choices = /^(Today|Contractor|No photos yet)/;
  assert.ok(buttons.length > 200, `only ${buttons.length} buttons read`);
  assert.deepEqual(buttons.filter((button) => !button.icon && !choices.test(button.label)).map((button) => `${button.at} ${button.label}`), []);
});

test("the same action looks the same: taking away is red, a pause is not, cancelling and clearing are quiet", () => {
  // Suspending access can be undone and stands beside Revoke, which cannot: the two must not look alike.
  const looks = [[/^(Remove|Delete|Discard|Withdraw|Revoke)/, "danger"], [/^Suspend/, "secondary"], [/^(Cancel|Clear)/, "quiet"]];
  const wrong = buttons.filter(({ label, look }) => look && looks.some(([words, wanted]) => words.test(label) && look !== wanted));
  assert.deepEqual(wrong.map((button) => `${button.at} ${button.label} (${button.look})`), []);
});

test("the same word has the same icon", () => {
  // The first pattern that fits decides; a photo or a file keeps the icon of what is added.
  const icons = [[/^Sign in/, "LogIn"], [/^Sign out/, "LogOut"], [/^Sign/, "PenLine"], [/^Add (photo|from gallery|file|sources)/, null], [/^(Add|New(?! PIN))\b/, "Plus"], [/^(Remove|Delete|Discard|Throw)/, "Trash2"], [/^(Clear|Reset)/, "Eraser"], [/^(Cancel|Close$)/, "X"], [/^Back/, "ArrowLeft"], [/^Save\b/, "Save"], [/^Download/, "Download"], [/^Search/, "Search"], [/^Edit\b/, "Pencil"], [/^(Retry|Try again|Reload)/, "RefreshCw"], [/^Withdraw/, "Ban"]];
  const expected = (label) => icons.find(([words]) => words.test(label))?.[1];
  const wrong = buttons.filter(({ label, icon }) => icon && expected(label) && expected(label) !== icon);
  assert.deepEqual(wrong.map((button) => `${button.at} ${button.label} (${button.icon})`), []);
});
