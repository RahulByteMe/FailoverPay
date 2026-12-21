import { registerGateway } from "./gateway.service.js";

async function main() {
  await registerGateway("MOCK_GATEWAY", 1);
  await registerGateway("MOCK_DECLINE_GATEWAY", 2);;

  console.log("Both mock gateways registered successfully");
}

main()
  .catch(console.error);