import { registerGateway } from "./gateway.service.js";

async function main() {
  await registerGateway("MOCK_DECLINE_GATEWAY");
  await registerGateway("MOCK_GATEWAY");

  console.log("Both mock gateways registered successfully");
}

main()
  .catch(console.error);