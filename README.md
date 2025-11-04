

## Multisig Escrow SPL Vault
[![Txtx](https://img.shields.io/badge/Operated%20with-Txtx-gree?labelColor=gray)](https://txtx.sh)

Multi signature escrow vault - taking and making are enforced to be handle by a multisig accounts.

![token](./img/escrow_vault.png)

## 1.- Token Mint with screen shot and hash of mint in readme

```
Name: 4lp3ngl0w_1 (token A)
Address:  BChiNFHrMigfXDWMZwGVD3VcV7UsPjXWCa1mHiSUuE4z
Decimals:  9
Transaction: 4vdZ1D8ARGTRkz4YAcrJ7LPGNqRGRz1TCL6yiqzNro8UhK6hEkXMimwd6PdqdvAD5UfuKMQ3BQYSAPNd6LWKdFkt
```
![token](./img/mint_4lpn_1.png)
```
Name: 4lp3ngl0w_2 (Token B)
Address:  6iJoooAT2ejx9FjAknVBAVNWsoYzS7bvZ45WNoJjtsgk
Decimals:  9 https://solscan.io/tx/
Transaction: 2a1r7W6hBL8nTWQWvVAbebG3Y6hhcXQXTY9FHLyAAkzbCNbFnB5Tq8s8WPC2L7mk7kAmaapZLL7TsUvnJrGkL7iW
```
![token](./img/mint_4lpn_2.png)

- Escrow Vault (Main Program):
[CGTffqQAYd8jbQTNVPzQ3onGopBrxvw87retJ6DW62ek](https://solscan.io/account/CGTffqQAYd8jbQTNVPzQ3onGopBrxvw87retJ6DW62ek?cluster=devnet)

- Escrow account (Escrow Vault PDA) : [fqivSKbEi3oxGdp9C3sDLR1e75VmYxRmBsEZqLN7sfy](https://solscan.io/account/fqivSKbEi3oxGdp9C3sDLR1e75VmYxRmBsEZqLN7sfy?cluster=devnet)

- Vault (PDA ATA): [C8arbdDFWfMWWyhFD5XLn1tiCtxHVvTLFaqaubnuGvSo](https://solscan.io/account/C8arbdDFWfMWWyhFD5XLn1tiCtxHVvTLFaqaubnuGvSo?cluster=devnet)

## 2.- Vault with screen shot and hash tokens being locked in VAULT in readme
- Locking Tokens in Vault
![Create Escrow](./img/make_offer.png)
Tx id: [4tKgg9RYvu7PnXEkHE7pHPisoEVySywNNxjwazx6oSFrfUrWJDPijkiU5uhdAh9saKKNjRvaU1wKrGhSkfrMaRGw](https://solscan.io/tx/4tKgg9RYvu7PnXEkHE7pHPisoEVySywNNxjwazx6oSFrfUrWJDPijkiU5uhdAh9saKKNjRvaU1wKrGhSkfrMaRGw?cluster=devnet)



## 3.- Escrow with screen shot and hash of Tx completing the escrow  in readme

![Settle Escrow](./img/take_offer.png)
Tx id: [3mgLohvuWNAjQmi2moCux8UngRo9DdN3TZPym3LK2EAcjobLDbU3JVQkimyhEp39Sb9hKW2hYJ9riGz9tyNGMDRs](https://solscan.io/tx/3mgLohvuWNAjQmi2moCux8UngRo9DdN3TZPym3LK2EAcjobLDbU3JVQkimyhEp39Sb9hKW2hYJ9riGz9tyNGMDRs?cluster=devnet)

- Note:
    - For testing purposes the vault creator is the same as the one settling the escrow, but you can see on the img above that  tokens are being sent from vault fqivS...LN7sfy to the one settling the escrow.

#### Operations
- Testing (solana kite)
```
anchor t
```
- deployment anchor
```
anchor deploy  anchor t --provider.cluster devnet
```
- deployment txtx
```
make deploy
```

## TODO

- complete txtx program invocations
- fix [runbooks deployment script](escrow-vault/runbooks/deployments/deploy.tx) 
- integrate squads for multisig
