use anchor_lang::prelude::*;
use crate::shared::*;
use crate::state::Offer;
use crate::error::ErrorCode;

use anchor_spl::{
    associated_token::AssociatedToken,
    token_interface::{Mint,TokenInterface,TokenAccount}
};


#[derive(Accounts)]
pub struct TakeOffer<'info> {
    pub associated_token_program: Program<'info, AssociatedToken>,

    pub token_program: Interface<'info, TokenInterface>,

    pub system_program: Program<'info, System>,

    #[account(mut)]
    pub taker: Signer<'info>,

    #[account(mut)]
    pub maker: SystemAccount<'info>,

    pub token_mint_a: InterfaceAccount<'info,Mint>,

    pub token_mint_b: InterfaceAccount<'info,Mint>,

    #[account(
        init_if_needed,
        payer = taker,
        associated_token::mint = token_mint_a,
        associated_token::authority = taker,
        associated_token::token_program = token_program
    )]
    pub taker_token_account_a: InterfaceAccount<'info, TokenAccount>,

    #[account(
        init_if_needed,
        payer = taker,
        associated_token::mint = token_mint_b,
        associated_token::authority = taker,
        associated_token::token_program = token_program
    )]
    pub taker_token_account_b: InterfaceAccount<'info, TokenAccount>,


    #[account(
        init_if_needed,
        payer = taker,
        associated_token::mint = token_mint_b,
        associated_token::authority = maker,
        associated_token::token_program = token_program
    )]
    pub maker_token_account_b: InterfaceAccount<'info, TokenAccount>,

    #[account(
        mut,
        close = maker,
        has_one = maker,
        has_one = token_mint_b,
        seeds = [b"offer", offer.id.to_le_bytes().as_ref()],
        bump = offer.bump
    )]
    pub offer: Account<'info, Offer>,


    #[account(
        mut,
        associated_token::mint = token_mint_a,
        associated_token::authority = offer,
        associated_token::token_program = token_program
    )]
    pub vault: InterfaceAccount<'info, TokenAccount>, // ATA owned by PDA offer

}

// Handle the take offer instruction by:
// 1. Sending the wanted tokens from the taker to the maker
// 2. Withdrawing the offered tokens from the vault to the taker and closing the vault
pub fn take_offer(ctx: Context<TakeOffer>) -> Result<()> {

    // fail fast pay maker first, fail if taker has no balance
    transfer_tokens(
            &ctx.accounts.taker_token_account_b,
            &ctx.accounts.maker_token_account_b,
            &ctx.accounts.offer.token_b_wanted_amount,
            &ctx.accounts.token_mint_b,
            &ctx.accounts.taker.to_account_info(),
            &ctx.accounts.token_program,
            None
    ).map_err(|_| ErrorCode::InsufficientTakerBalance)?;


    let offer_account_seeds = &[
        b"offer",
        &ctx.accounts.offer.id.to_le_bytes()[..],
        &[ctx.accounts.offer.bump]
    ];

    let signers_seeds = Some(&offer_account_seeds[..]);

    // we know vault has balance
    transfer_tokens(
        &ctx.accounts.vault,
        &ctx.accounts.taker_token_account_a,
        &ctx.accounts.vault.amount,
        &ctx.accounts.token_mint_a,
        &ctx.accounts.offer.to_account_info(),
        &ctx.accounts.token_program,
        signers_seeds
    ).map_err(|_| ErrorCode::InsufficientMakerBalance)?;

    // close the vault (offer ata) if prev 2 txx successful
    close_token_account(
        &ctx.accounts.vault,
        &ctx.accounts.taker.to_account_info(),
        &ctx.accounts.offer.to_account_info(),
        &ctx.accounts.token_program,
        signers_seeds
    )?;
    Ok(())
}
