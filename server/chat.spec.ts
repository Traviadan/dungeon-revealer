import { createPubSub } from "@graphql-yoga/subscription";
import { createChat } from "./chat";

const send = (rawContent: string, variables: Record<string, any> = {}) => {
  const chat = createChat({ pubSub: createPubSub() });
  const error = chat.addUserMessage({
    authorName: "Hans",
    rawContent,
    variables,
  });
  return { error, message: chat.getMessages()[0] as any };
};

test("rolls inline dice", () => {
  const { error, message } = send("Attack [1d20] and [2d6 + 3]");
  expect(error).toEqual(null);
  expect(message.content).toEqual("Attack {0} and {1}");
  expect(message.diceRolls).toHaveLength(2);
});

test("keeps invalid dice notations as text", () => {
  expect(send("[foo]").message.content).toEqual("[foo]");
});

test("evaluates templates with variables and dice rolls", () => {
  const { error, message } = send(
    `{% assign roll = "1d1" | diceRoll %}{% assign sum = roll.result | plus: vars.skill.value.score %}{{context.authorName}}: {% renderDiceRoll roll %} = {{sum}} {% if sum >= 3 %}hit{% else %}miss{% endif %}`,
    { skill: { label: "Fly", value: { score: 2 } } }
  );
  expect(error).toEqual(null);
  expect(message.content).toEqual("Hans: {r0} = 3 hit");
  expect(message.referencedDiceRolls).toHaveLength(1);
});

test("rolls dice within variables", () => {
  const { error, message } = send(
    "{% renderDiceRoll vars.a %}{{vars.a.result}}",
    {
      a: "[1d1]",
    }
  );
  expect(error).toEqual(null);
  expect(message.content).toContain("1");
});

test("can not access files", () => {
  expect(send("{% include 'package.json' %}").error).not.toEqual(null);
});

test.each([
  ["a single roll", "[9999999d6]", {}],
  ["multiple rolls", "[600d6] [600d6]", {}],
  ["complex rolls", "[9999999d6kh1]", {}],
  ["the diceRoll filter", `{% assign a = "9999999d6" | diceRoll %}`, {}],
  [
    "a loop",
    `{% for i in (1..20) %}{% assign a = "100d6" | diceRoll %}{% endfor %}`,
    {},
  ],
  ["variables", "foo", { a: "[9999999d6]" }],
])("limits the amount of dice for %s", (_, content, variables) => {
  const { error, message } = send(content, variables);
  expect(error).toEqual("A message can not contain more than 1000 dice.");
  expect(message).toEqual(undefined);
});

test.each([
  [
    "nested loops",
    "{% for i in (1..3000) %}{% for j in (1..5000) %}{% assign a = j | times: 3 %}{% endfor %}{% endfor %}",
  ],
  ["huge ranges", "{% for i in (1..99999999) %}a{% endfor %}"],
  ["huge messages", "a".repeat(200_000)],
  [
    "huge results",
    "{% for i in (1..1000) %}" + "a".repeat(1000) + "{% endfor %}",
  ],
])("rejects %s without blocking", (_, content) => {
  const start = Date.now();
  const { error, message } = send(content);
  expect(error).toEqual(expect.any(String));
  expect(message).toEqual(undefined);
  expect(Date.now() - start).toBeLessThan(3000);
});
