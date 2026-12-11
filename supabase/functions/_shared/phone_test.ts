import { normalizeContactEmail, normalizePhone, phoneSearchVariants, phonesMatch } from "./phone.ts";

Deno.test("phone contact matching accepts local and international Egyptian formats", () => {
  if (normalizePhone("01012345678") !== "+201012345678") {
    throw new Error("local Egyptian number did not normalize");
  }
  if (!phonesMatch("01012345678", "+201012345678")) {
    throw new Error("equivalent authorized numbers did not match");
  }
  if (!phoneSearchVariants("+201012345678").includes("01012345678")) {
    throw new Error("phone lookup did not include the local stored format");
  }
});

Deno.test("phone contact matching rejects invalid or different numbers", () => {
  if (phonesMatch("not-a-phone", "+201012345678")) {
    throw new Error("invalid phone matched an authorized contact");
  }
  if (phonesMatch("01012345678", "+201112345678")) {
    throw new Error("different phone matched an authorized contact");
  }
});

Deno.test("email contact matching trims and compares case-insensitively", () => {
  if (normalizeContactEmail("  Client.Name+UF@example.com ") !== "client.name+uf@example.com") {
    throw new Error("valid email did not normalize");
  }
  if (normalizeContactEmail("not-an-email") !== null) {
    throw new Error("invalid email was accepted");
  }
});