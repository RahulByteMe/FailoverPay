import { registerGateway } from "./gateway.service.js";

async function main() {
  await registerGateway("MOCK_GATEWAY", 1);
  await registerGateway("MOCK_DECLINE_GATEWAY", 2);
  await registerGateway("MOCK_UNKNOWN_GATEWAY", 0);

  console.log("All mock gateways registered successfully");
}

main()
  .catch(console.error);