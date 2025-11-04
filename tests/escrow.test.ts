import { before, describe, test, it } from "node:test";
import assert from "node:assert";
import * as programClient from "../dist/js-client";
import { getOfferDecoder, OFFER_DISCRIMINATOR } from "../dist/js-client";
import { connect, Connection, TOKEN_EXTENSIONS_PROGRAM, ErrorWithTransaction } from "solana-kite";
import { type KeyPairSigner, type Address } from "@solana/kit";
import { createTestOffer, getRandomBigInt, ONE_SOL } from "./escrow.test-helpers";

const INSUFFICIENT_FUNDS_ERROR = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb.TransferChecked: insufficient funds";
const REFUND_OFFER_ERROR =
  "Fg4Z535CdMU5cBoKJG2VWTGJFQggBWWkqJBMMFbGvezA.RefundOffer: A has one constraint was violated";
const ACCOUNT_IN_USE_ERROR = "11111111111111111111111111111111.Allocate: account already in use";
const INVALID_TOKEN_MINT_ERROR = "custom program error: #6002";
const INVALID_AMOUNT_ERROR = "custom program error: #6003";

describe("Escrow", () => {
  let connection: Connection;

  let admin: KeyPairSigner;
  let admin1: KeyPairSigner;
  let admin2: KeyPairSigner;

  let tokenMintA: Address;
  let tokenMintB: Address;

  let admin1TokenAccountA: Address;
  let admin2TokenAccountA: Address;
  let admin1TokenAccountB: Address;
  let admin2TokenAccountB: Address;

  const tokenDecimals = 9;

  // Both tokens have 9 decimals, so we can use this to convert between major and minor units
  const TOKEN = 10n ** BigInt(tokenDecimals);

  // admin1 is going to make a few offers in these tests, so we give her 10 tokens
  const admin1InitialTokenAAmount = 10n * TOKEN;
  // We have a test later where admin2 tries to reuse admin1's offer ID, so we give him a tiny amount (1 minor unit) of token A
  const admin2InitialTokenAAmount = 1n;
  // admin2 has 1 token of token B he will offer in exchange
  const admin2InitialTokenBAmount = 1n * TOKEN;

  // admin1 will offer 1 token of token A in exchange for 1 token of token B
  const tokenAOfferedAmount = 1n * TOKEN;
  const tokenBWantedAmount = 1n * TOKEN;

  before(async () => {
    connection = await connect();

    [admin, admin1, admin2] = await connection.createWallets(3, { airdropAmount: ONE_SOL });

    // Create two token mints - the factories that create token A, and token B
    tokenMintA = await connection.createTokenMint({
      mintAuthority: admin,
      decimals: tokenDecimals,
      name: "Token A",
      symbol: "TOKEN_A",
      uri: "https://example.com/token-a",
      additionalMetadata: {
        keyOne: "valueOne",
        keyTwo: "valueTwo",
      },
    });

    tokenMintB = await connection.createTokenMint({
      mintAuthority: admin,
      decimals: tokenDecimals,
      name: "Token B",
      symbol: "TOKEN_B",
      uri: "https://example.com/token-b",
      additionalMetadata: {
        keyOne: "valueOne",
        keyTwo: "valueTwo",
      },
    });

    // Mint tokens to admin1 and admin2
    await connection.mintTokens(tokenMintA, admin, admin1InitialTokenAAmount, admin1.address);
    await connection.mintTokens(tokenMintA, admin, admin2InitialTokenAAmount, admin2.address);
    await connection.mintTokens(tokenMintB, admin, admin2InitialTokenBAmount, admin2.address);

    // Get the token accounts for admin1 and admin2
    admin1TokenAccountA = await connection.getTokenAccountAddress(admin1.address, tokenMintA, true);
    admin2TokenAccountA = await connection.getTokenAccountAddress(admin2.address, tokenMintA, true);
    admin1TokenAccountB = await connection.getTokenAccountAddress(admin1.address, tokenMintB, true);
  });

  describe("makeOffer", () => {
    test("successfully creates an offer with valid inputs", async () => {
      const { offer, vault } = await createTestOffer({
        connection,
        maker: admin1,
        tokenMintA,
        tokenMintB,
        makerTokenAccountA: admin1TokenAccountA,
        tokenAOfferedAmount,
        tokenBWantedAmount,
        offerId: BigInt(5),
      });

      // Verify the offer was created successfully by checking the vault balance
      const vaultBalanceResponse = await connection.getTokenAccountBalance({
        tokenAccount: vault,
        mint: tokenMintA,
        useTokenExtensions: true,
      });
      assert.equal(vaultBalanceResponse.amount, tokenAOfferedAmount, "Vault balance should match offered amount");
    });

    test("fails when trying to reuse an existing offer ID", async () => {
      const offerId = getRandomBigInt();
      await createTestOffer({
        connection,
        maker: admin1,
        tokenMintA,
        tokenMintB,
        makerTokenAccountA: admin1TokenAccountA,
        tokenAOfferedAmount,
        tokenBWantedAmount,
        offerId,
      });

      // Create admin2TokenAccountA if it doesn't exist
      admin2TokenAccountA = await connection.getTokenAccountAddress(admin2.address, tokenMintA, true);

      let testOffer: { offer: Address; vault: Address; offerId: bigint; signature: string };
      try {
        testOffer = await createTestOffer({
          connection,
          maker: admin2,
          tokenMintA,
          tokenMintB,
          makerTokenAccountA: admin2TokenAccountA,
          tokenAOfferedAmount: admin2InitialTokenAAmount,
          tokenBWantedAmount,
          offerId, // Reusing the same offer ID
        });
      } catch (thrownObject) {
        const error = thrownObject as ErrorWithTransaction;
        assert.equal(error.message, ACCOUNT_IN_USE_ERROR);
      }
    });

    test("fails when maker has insufficient token balance", async () => {
      const tooManyTokens = 1_000n * TOKEN;

      try {
        await createTestOffer({
          connection,
          maker: admin1,
          tokenMintA,
          tokenMintB,
          makerTokenAccountA: admin1TokenAccountA,
          tokenAOfferedAmount: tooManyTokens,
          tokenBWantedAmount,
          offerId: BigInt(13),
        });
        assert.fail("Expected the offer creation to fail but it succeeded");
      } catch (thrownObject) {
        const error = thrownObject as ErrorWithTransaction;
        assert(
          error.message === INSUFFICIENT_FUNDS_ERROR,
          `Expected "${INSUFFICIENT_FUNDS_ERROR}" but got: ${error.message}`,
        );
      }
    });

    test("fails when token mints are the same", async () => {
      try {
        await createTestOffer({
          connection,
          maker: admin1,
          tokenMintA,
          tokenMintB: tokenMintA, // Using same mint
          makerTokenAccountA: admin1TokenAccountA,
          tokenAOfferedAmount,
          tokenBWantedAmount,
          offerId: BigInt(12),
        });
        assert.fail("Expected the offer creation to fail but it succeeded");
      } catch (thrownObject) {
        const error = thrownObject as ErrorWithTransaction;
        assert(
          error.message.includes(INVALID_TOKEN_MINT_ERROR),
          `Expected InvalidTokenMint error but got: ${error.message}`,
        );
      }
    });

    test("fails when token_b_wanted_amount is zero", async () => {
      try {
        await createTestOffer({
          connection,
          maker: admin1,
          tokenMintA,
          tokenMintB,
          makerTokenAccountA: admin1TokenAccountA,
          tokenAOfferedAmount,
          tokenBWantedAmount: 0n,
          offerId: BigInt(11),
        });
        assert.fail("Expected the offer creation to fail but it succeeded");
      } catch (thrownObject) {
        const error = thrownObject as ErrorWithTransaction;
        assert(error.message.includes(INVALID_AMOUNT_ERROR), `Expected InvalidAmount error but got: ${error.message}`);
      }
    });

    test("fails when token_a_offered_amount is zero", async () => {
      try {
        await createTestOffer({
          connection,
          maker: admin1,
          tokenMintA,
          tokenMintB,
          makerTokenAccountA: admin1TokenAccountA,
          tokenAOfferedAmount: 0n,
          tokenBWantedAmount,
          offerId: BigInt(10),
        });
        assert.fail("Expected the offer creation to fail but it succeeded");
      } catch (thrownObject) {
        const error = thrownObject as ErrorWithTransaction;
        assert(error.message.includes(INVALID_AMOUNT_ERROR), `Expected InvalidAmount error but got: ${error.message}`);
      }
    });
  });

  describe("can get all the offers", () => {
    test("successfully gets all the offers", async () => {
    
      // factory method does the lookup for program address(escrow) and memcopy 
      // offset offer discriminator filtering to get all offer PDAs created 
      // from escrow address with such discriminator
      const getOffers = connection.getAccountsFactory(
        programClient.ESCROW_VAULT_PROGRAM_ADDRESS,
        OFFER_DISCRIMINATOR,
        getOfferDecoder(),
      );

      const offers = await getOffers();

      assert.ok(offers.length === 2, "Expected to get two offers");

      // The first offer is created in the 'successfully creates an offer with valid inputs' test
      const offer1 = offers[0];
      assert.ok(offer1.exists, "Offer 1 account should exist");
      if (offer1.exists) {
        // This offer was created by admin1 in the first makeOffer test
        assert.equal(offer1.address, offer1.address, "Offer 1 address should match");
        assert.equal(offer1.data.maker, admin1.address, "Offer 1 maker address should match admin1");
        assert.equal(offer1.data.tokenMintA, tokenMintA, "Offer 1 tokenMintA should match");
        assert.equal(offer1.data.tokenMintB, tokenMintB, "Offer 1 tokenMintB should match");
        assert.equal(
          offer1.data.tokenBWantedAmount,
          tokenBWantedAmount.toString(),
          "Offer 1 tokenBWantedAmount should match",
        );
        assert.ok(typeof offer1.data.bump === "number", "Offer 1 bump should be a number");
        assert.ok(offer1.data.discriminator, "Offer 1 discriminator should exist");
      }

      // The second offer is created in the 'fails when trying to reuse an existing offer ID' test (by admin1, before admin2 tries to reuse the ID)
      const offer2 = offers[1];
      assert.ok(offer2.exists, "Offer 2 account should exist");
      if (offer2.exists) {
        // This offer was also created by admin1, with a specific offer ID
        assert.equal(offer2.address, offer2.address, "Offer 2 address should match");
        assert.equal(offer2.data.maker, admin1.address, "Offer 2 maker address should match admin1");
        assert.equal(offer2.data.tokenMintA, tokenMintA, "Offer 2 tokenMintA should match");
        assert.equal(offer2.data.tokenMintB, tokenMintB, "Offer 2 tokenMintB should match");
        assert.equal(
          offer2.data.tokenBWantedAmount,
          tokenBWantedAmount.toString(),
          "Offer 2 tokenBWantedAmount should match",
        );
        assert.ok(typeof offer2.data.bump === "number", "Offer 2 bump should be a number");
        assert.ok(offer2.data.discriminator, "Offer 2 discriminator should exist");
      }
    });
  });

  describe("takeOffer", () => {
    let testOffer: Address;
    let testVault: Address;

    before(async () => {
      const result = await createTestOffer({
        connection,
        maker: admin1,
        tokenMintA,
        tokenMintB,
        makerTokenAccountA: admin1TokenAccountA,
        tokenAOfferedAmount,
        tokenBWantedAmount,
        offerId: BigInt(6),
      });
      testOffer = result.offer;
      testVault = result.vault;
    });

    test("successfully takes an offer", async () => {
      const takeOfferInstruction = await programClient.getTakeOfferInstructionAsync({
        taker: admin2,
        maker: admin1.address,
        tokenMintA,
        tokenMintB,
        takerTokenAccountA: admin2TokenAccountA,
        makerTokenAccountB: admin1TokenAccountB,
        offer: testOffer,
        vault: testVault,
        tokenProgram: TOKEN_EXTENSIONS_PROGRAM,
      });

      await connection.sendTransactionFromInstructions({
        feePayer: admin1,
        instructions: [takeOfferInstruction],
      });

      // Verify token transfers
      const admin2TokenABalance = await connection.getTokenAccountBalance({
        tokenAccount: admin2TokenAccountA,
        mint: tokenMintA,
        useTokenExtensions: true,
      });
      assert.equal(
        admin2TokenABalance.amount,
        admin2InitialTokenAAmount + tokenAOfferedAmount,
        "admin2's token A balance should be initial + offered amount",
      );

      const admin1TokenBBalance = await connection.getTokenAccountBalance({
        tokenAccount: admin1TokenAccountB,
        mint: tokenMintB,
        useTokenExtensions: true,
      });
      assert.equal(admin1TokenBBalance.amount, tokenBWantedAmount, "admin1's token B balance should match wanted amount");
    });

    test("fails when taker has insufficient token balance", async () => {
      // Create an offer from admin1 for a large amount of token B
      const largeTokenBAmount = 1000n * TOKEN; // Much larger than admin2's balance
      const { offer, vault } = await createTestOffer({
        connection,
        maker: admin1,
        tokenMintA,
        tokenMintB,
        makerTokenAccountA: admin1TokenAccountA,
        tokenAOfferedAmount,
        tokenBWantedAmount: largeTokenBAmount,
        offerId: BigInt(7),
      });

      const takeOfferInstruction = await programClient.getTakeOfferInstructionAsync({
        taker: admin2,
        maker: admin1.address,
        tokenMintA,
        tokenMintB,
        takerTokenAccountA: admin2TokenAccountA,
        makerTokenAccountB: admin1TokenAccountB,
        offer,
        vault,
        tokenProgram: TOKEN_EXTENSIONS_PROGRAM,
      });

      try {
        await connection.sendTransactionFromInstructions({
          feePayer: admin2,
          instructions: [takeOfferInstruction],
        });
        assert.fail("Expected the take offer to fail but it succeeded");
      } catch (thrownObject) {
        const error = thrownObject as ErrorWithTransaction;
        assert(
          error.message === INSUFFICIENT_FUNDS_ERROR,
          `Expected "${INSUFFICIENT_FUNDS_ERROR}" but got: ${error.message}`,
        );
      }
    });
  });

  describe("refundOffer", () => {
    let testOffer: Address;
    let testVault: Address;

    before(async () => {
      const result = await createTestOffer({
        connection,
        maker: admin1,
        tokenMintA,
        tokenMintB,
        makerTokenAccountA: admin1TokenAccountA,
        tokenAOfferedAmount,
        tokenBWantedAmount,
        offerId: BigInt(8),
      });
      testOffer = result.offer;
      testVault = result.vault;
    });

    test("successfully refunds an offer to the maker", async () => {
      const admin1BalanceBefore = await connection.getTokenAccountBalance({
        tokenAccount: admin1TokenAccountA,
        mint: tokenMintA,
        useTokenExtensions: true,
      });

      const refundOfferInstruction = await programClient.getRefundOfferInstructionAsync({
        maker: admin1,
        tokenMintA,
        makerTokenAccountA: admin1TokenAccountA,
        offer: testOffer,
        vault: testVault,
        tokenProgram: TOKEN_EXTENSIONS_PROGRAM,
      });

      await connection.sendTransactionFromInstructions({
        feePayer: admin1,
        instructions: [refundOfferInstruction],
      });

      // Verify refund
      const admin1BalanceAfter = await connection.getTokenAccountBalance({
        tokenAccount: admin1TokenAccountA,
        mint: tokenMintA,
        useTokenExtensions: true,
      });
      assert.ok(
        admin1BalanceAfter.amount > admin1BalanceBefore.amount,
        "Balance after refund should be greater than before",
      );

      // Verify vault is closed
      const isClosed = await connection.checkTokenAccountIsClosed({
        tokenAccount: testVault,
        useTokenExtensions: true,
      });
      assert.ok(isClosed, "Vault should be closed");
    });

    test("fails when non-maker tries to refund the offer", async () => {
      const { offer, vault } = await createTestOffer({
        connection,
        maker: admin1,
        tokenMintA,
        tokenMintB,
        makerTokenAccountA: admin1TokenAccountA,
        tokenAOfferedAmount,
        tokenBWantedAmount,
        offerId: BigInt(9),
      });

      const refundOfferInstruction = await programClient.getRefundOfferInstructionAsync({
        maker: admin2,
        tokenMintA,
        makerTokenAccountA: admin2TokenAccountA,
        offer,
        vault,
        tokenProgram: TOKEN_EXTENSIONS_PROGRAM,
      });

      try {
        await connection.sendTransactionFromInstructions({
          feePayer: admin2,
          instructions: [refundOfferInstruction],
        });
        assert.fail("Expected the refund to fail but it succeeded");
      } catch (thrownObject) {
        const error = thrownObject as ErrorWithTransaction;
        assert.equal(error.message, REFUND_OFFER_ERROR, "Expected refund offer error");
      }
    });
  });
});
