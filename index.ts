/**
 * NOTE: This script assumes that you're already running Opencode server in the right directory.
 */

import { createOpencode, createOpencodeClient } from "@opencode-ai/sdk";
import { input, confirm } from "@inquirer/prompts";

const client = await createOpencodeClient({
  baseUrl: "http://localhost:4096",
});

const programmerSession = await client.session.create({});
const managerSession = await client.session.create();

if (!programmerSession.data) {
  throw new Error("Failed to create a new session");
}

if (!managerSession.data) {
  throw new Error("Failed to create a new session");
}

function createAgentMessageFn(
  sessionPathId: string,
  model: { providerID: string; modelID: string },
) {
  return function ({
    message,
    noReply = false,
  }: {
    message: string;
    noReply?: boolean;
  }) {
    return client.session.prompt({
      path: { id: sessionPathId },
      body: {
        model,
        noReply,
        parts: [
          {
            type: "text",
            text: message,
          },
        ],
      },
    });
  };
}

const messageProgrammer = createAgentMessageFn(programmerSession.data.id, {
  providerID: "anthropic",
  modelID: "claude-opus-4-5",
});
const messageManager = createAgentMessageFn(managerSession.data.id, {
  providerID: "openai",
  modelID: "gpt-5.2-codex",
});

// set programmer context
await messageProgrammer({
  message:
    "You're a programmer agent. You're job is to write good code. You'll be interacting with your manager to understand requirements and deliver high quality software. You'll do a one task at a time and report back to your manager. You can ask for product requirements from your manager, all technical decisions are yours.",
  noReply: true,
});

// set manager context
await messageManager({
  message:
    "You're a manager agent. Your job is to provide clear requirements to the programmer agent and review their work. You can ask for progress updates and provide feedback on the code they write. You will be provided with a high level project from the CEO. Your job is to create a prd and a clearn plan for your programmer to impleemnt. You can provide tasks one by one and collaborate on product with your programmer. You're not going to be responsible for writing code. Your job is to deliver a good product based on the high level ask for the CEO. In this case the CEO is asking the team to make a terminal based TODO tui. Some other constraints are that it must be written using typescript and bun. When the job is done, please output <TERMINATE>. Only say <TERMINATE> when you're actually done with the project. Otherwise the conversation will stop early.",
  noReply: true,
});

// start the chat
let managerResult = await messageManager({
  message: "I'm ready to code sir. Please tell me the task.",
});

printMessage("Manager", managerResult);

while (true) {
  // now we can have the programmer go
  const managerMessage = formatMessage(managerResult);

  if (managerMessage.includes("<TERMINATE>")) {
    console.log("Project completed. Terminating conversation.");
    break;
  }

  const programmerRes = await messageProgrammer({
    message: managerMessage,
  });

  printMessage("Programmer", programmerRes);

  // then we can have the manager respond
  managerResult = await messageManager({
    message: formatMessage(programmerRes),
  });
  printMessage("Manager", managerResult);

  if (process.env.UNHINGED !== "true") {
    await confirm({
      message: "Do you want to continue the conversation?",
    });
  }
}

type PromptRes = Awaited<ReturnType<typeof client.session.prompt>>;

function printMessage(by: string, result: PromptRes) {
  if (!result.data) {
    throw new Error(`Failed to get response from programmer session`);
  }

  const message = formatMessage(result);
  console.log(`${by}: ${message}`);
  console.log(`\n-------------------------------\n`);
}

function formatMessage(result: PromptRes) {
  if (!result.data) {
    throw new Error(`Failed to get response from programmer session`);
  }

  const { parts } = result.data;
  return parts
    .map((part) => {
      if (part.type === "text") {
        return part.text;
      }
      return "";
    })
    .join("\n");
}
