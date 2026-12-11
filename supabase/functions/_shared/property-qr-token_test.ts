import { createPropertyQrToken, verifyPropertyQrToken } from "./property-qr-token.ts";

Deno.test("property QR token validates only its signed property", async () => {
  const propertyId = "123e4567-e89b-12d3-a456-426614174000";
  const token = await createPropertyQrToken(propertyId, "unit-test-secret");
  if (!await verifyPropertyQrToken(propertyId, token, "unit-test-secret")) {
    throw new Error("a valid property QR token was rejected");
  }
  if (await verifyPropertyQrToken("123e4567-e89b-12d3-a456-426614174001", token, "unit-test-secret")) {
    throw new Error("a property QR token was accepted for another property");
  }
  if (await verifyPropertyQrToken(propertyId, token, "different-test-secret")) {
    throw new Error("a property QR token was accepted with a different secret");
  }
  if (await verifyPropertyQrToken(propertyId, "invalid", "unit-test-secret")) {
    throw new Error("a malformed property QR token was accepted");
  }
});