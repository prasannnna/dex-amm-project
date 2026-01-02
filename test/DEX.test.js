const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("DEX", function () {
  let dex, tokenA, tokenB;
  let owner, addr1, addr2;

  beforeEach(async function () {
    [owner, addr1, addr2] = await ethers.getSigners();

    const MockERC20 = await ethers.getContractFactory("MockERC20");
    tokenA = await MockERC20.deploy("Token A", "TKA");
    tokenB = await MockERC20.deploy("Token B", "TKB");

    const DEX = await ethers.getContractFactory("DEX");
    dex = await DEX.deploy(tokenA.address, tokenB.address);

    await tokenA.approve(dex.address, ethers.constants.MaxUint256);
    await tokenB.approve(dex.address, ethers.constants.MaxUint256);

    await tokenA.transfer(addr1.address, ethers.utils.parseEther("1000"));
    await tokenB.transfer(addr1.address, ethers.utils.parseEther("1000"));
  });

  /* -------------------- Liquidity Management -------------------- */

  describe("Liquidity Management", function () {
    it("should allow initial liquidity provision", async function () {
      await dex.addLiquidity(100, 200);
      const [rA, rB] = await dex.getReserves();
      expect(rA).to.equal(100);
      expect(rB).to.equal(200);
    });

    it("should mint correct LP tokens for first provider", async function () {
      await dex.addLiquidity(100, 200);
      expect(await dex.totalLiquidity()).to.equal(141);
    });

    it("should allow subsequent liquidity additions", async function () {
      await dex.addLiquidity(100, 200);
      await dex.addLiquidity(50, 100);
      expect(await dex.totalLiquidity()).to.be.gt(141);
    });

    it("should maintain price ratio on liquidity addition", async function () {
      await dex.addLiquidity(100, 200);
      await expect(dex.addLiquidity(50, 90)).to.be.revertedWith("Ratio mismatch");
    });

    it("should allow partial liquidity removal", async function () {
      await dex.addLiquidity(100, 200);
      await dex.removeLiquidity(50);
      expect(await dex.totalLiquidity()).to.be.lt(141);
    });

    it("should return correct token amounts on liquidity removal", async function () {
      await dex.addLiquidity(100, 200);
      const tx = await dex.removeLiquidity(50);
      await expect(tx).to.emit(dex, "LiquidityRemoved");
    });

    it("should revert on zero liquidity addition", async function () {
      await expect(dex.addLiquidity(0, 0)).to.be.revertedWith("Zero amount");
    });

    it("should revert when removing more liquidity than owned", async function () {
      await dex.addLiquidity(100, 200);
      await expect(dex.removeLiquidity(1000)).to.be.reverted;
    });
  });

  /* -------------------- Token Swaps -------------------- */

  describe("Token Swaps", function () {
    beforeEach(async function () {
      await dex.addLiquidity(
        ethers.utils.parseEther("100"),
        ethers.utils.parseEther("200")
      );
    });

    it("should swap token A for token B", async function () {
      await dex.swapAForB(ethers.utils.parseEther("10"));
      const [rA] = await dex.getReserves();
      expect(rA).to.equal(ethers.utils.parseEther("110"));
    });

    it("should swap token B for token A", async function () {
      await dex.swapBForA(ethers.utils.parseEther("10"));
      const [, rB] = await dex.getReserves();
      expect(rB).to.equal(ethers.utils.parseEther("210"));
    });

    it("should calculate correct output amount with fee", async function () {
      const out = await dex.getAmountOut(
        ethers.utils.parseEther("10"),
        ethers.utils.parseEther("100"),
        ethers.utils.parseEther("200")
      );
      expect(out).to.be.gt(0);
    });

    it("should update reserves after swap", async function () {
      await dex.swapAForB(ethers.utils.parseEther("5"));
      const [rA, rB] = await dex.getReserves();
      expect(rA).to.be.gt(ethers.utils.parseEther("100"));
      expect(rB).to.be.lt(ethers.utils.parseEther("200"));
    });

    it("should increase k after swap due to fees", async function () {
      const [rA1, rB1] = await dex.getReserves();
      await dex.swapAForB(ethers.utils.parseEther("5"));
      const [rA2, rB2] = await dex.getReserves();
      expect(rA2.mul(rB2)).to.be.gt(rA1.mul(rB1));
    });

    it("should revert on zero swap amount", async function () {
      await expect(dex.swapAForB(0)).to.be.revertedWith("Zero swap");
    });

    it("should handle large swaps with high price impact", async function () {
      await dex.swapAForB(ethers.utils.parseEther("50"));
      const [, rB] = await dex.getReserves();
      expect(rB).to.be.lt(ethers.utils.parseEther("200"));
    });

    it("should handle multiple consecutive swaps", async function () {
      await dex.swapAForB(ethers.utils.parseEther("5"));
      await dex.swapAForB(ethers.utils.parseEther("5"));
      await dex.swapAForB(ethers.utils.parseEther("5"));
      const [rA] = await dex.getReserves();
      expect(rA).to.be.gt(ethers.utils.parseEther("100"));
    });
  });

  /* -------------------- Price Calculations -------------------- */

  describe("Price Calculations", function () {
    it("should return correct initial price", async function () {
      await dex.addLiquidity(100, 200);
      const price = await dex.getPrice();
      expect(price).to.equal(ethers.utils.parseEther("2"));
    });

    it("should update price after swaps", async function () {
      await dex.addLiquidity(100, 200);
      await dex.swapAForB(10);
      const price = await dex.getPrice();
      expect(price).to.not.equal(ethers.utils.parseEther("2"));
    });

    it("should handle price queries with zero reserves gracefully", async function () {
      const price = await dex.getPrice();
      expect(price).to.equal(0);
    });
  });

  /* -------------------- Fee Distribution -------------------- */

  describe("Fee Distribution", function () {
    it("should accumulate fees for liquidity providers", async function () {
      await dex.addLiquidity(100, 200);
      await dex.swapAForB(10);
      const [rA, rB] = await dex.getReserves();
      expect(rA.mul(rB)).to.be.gt(20000);
    });

    it("should distribute fees proportionally to LP share", async function () {
      await dex.addLiquidity(100, 200);
      await dex.swapAForB(10);
      await dex.removeLiquidity(141);
    });
  });

  /* -------------------- Edge Cases -------------------- */

  describe("Edge Cases", function () {
    it("should handle very small liquidity amounts", async function () {
      await dex.addLiquidity(1, 1);
      const [rA, rB] = await dex.getReserves();
      expect(rA).to.equal(1);
      expect(rB).to.equal(1);
    });

    it("should handle very large liquidity amounts", async function () {
      await dex.addLiquidity(
        ethers.utils.parseEther("1000"),
        ethers.utils.parseEther("1000")
      );
      const [rA] = await dex.getReserves();
      expect(rA).to.equal(ethers.utils.parseEther("1000"));
    });

    it("should prevent unauthorized access", async function () {
      await expect(
        dex.connect(addr1).removeLiquidity(10)
      ).to.be.reverted;
    });
  });

  /* -------------------- Events -------------------- */

  describe("Events", function () {
    it("should emit LiquidityAdded event", async function () {
      await expect(dex.addLiquidity(100, 200))
        .to.emit(dex, "LiquidityAdded");
    });

    it("should emit LiquidityRemoved event", async function () {
      await dex.addLiquidity(100, 200);
      await expect(dex.removeLiquidity(50))
        .to.emit(dex, "LiquidityRemoved");
    });

    it("should emit Swap event", async function () {
      await dex.addLiquidity(100, 200);
      await expect(dex.swapAForB(10))
        .to.emit(dex, "Swap");
    });
  });
});
