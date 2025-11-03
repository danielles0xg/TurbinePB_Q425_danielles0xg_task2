.PHONY: deploy

# Default keypair path
KEYPAIR ?= $(HOME)/.config/solana/id.json

deploy:
	@echo "✓ Checking keypair: $(KEYPAIR)"
	@if [ ! -f "$(KEYPAIR)" ]; then \
		echo "✗ Keypair not found: $(KEYPAIR)"; \
		exit 1; \
	fi
	@echo "✓ Deploying to devnet..."
	@export DEPLOYER_KEYPAIR_PATH="$(KEYPAIR)" && \
	export MAKER_KEYPAIR_PATH="$(KEYPAIR)" && \
	export TAKER_KEYPAIR_PATH="$(KEYPAIR)" && \
	txtx run deploy --env devnet
