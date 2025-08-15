"use client";
import { SigningCosmWasmClient } from "@cosmjs/cosmwasm-stargate";
import { sha256 } from "@cosmjs/crypto";
import { fromHex, toHex } from "@cosmjs/encoding";
import { GasPrice } from "@cosmjs/stargate";
import { useEffect, useState } from "react";
const CONTRACT_ADDRESS = `bbn1pdv9uea8kz8c6azmtpzget6awz5xx5qf22r9n5ejrhlvurlxrq5qxlm8jj`;

interface StoredData {
  data: {
    originalText: string;
    btc_height: number;
    btc_timestamp: string;
    saved_at_btc_epoch: number;
  };
  finalized: boolean;
  latest_finalized_epoch: number;
}

export default function Home() {
  const [isConnected, setIsConnected] = useState(false);
  const [walletAddress, setWalletAddress] = useState("");
  const [babyBalance, setBabyBalance] = useState("0.00");
  const [balanceError, setBalanceError] = useState("");
  const [isLoadingBalance, setIsLoadingBalance] = useState(false);

  const [dataToStore, setDataToStore] = useState("");
  const [dataHash, setDataHash] = useState("");
  const [storedData, setStoredData] = useState<StoredData | null>(null);
  const [isStoringData, setIsStoringData] = useState(false);
  const [isQueryingData, setIsQueryingData] = useState(false);

  const BABYLON_CONFIG = {
    chainId: "bbn-test-5",
    chainName: "Babylon Genesis Testnet",
    rpc: "https://babylon-testnet-rpc.nodes.guru",
    rest: "https://babylon-testnet-api.nodes.guru",
    feeToken: "ubbn",
    coinDenom: "BBN",
    coinMinimalDenom: "ubbn",
    coinDecimals: 6,
    gasPriceStep: {
      low: 0.001,
      average: 0.002,
      high: 0.003,
    },
  };

  useEffect(() => {
    checkWalletConnection();
  }, []);

  const checkWalletConnection = async () => {
    if (typeof window !== "undefined" && window.keplr) {
      try {
        await window.keplr.experimentalSuggestChain(BABYLON_CONFIG);

        const signer = await window.keplr.getOfflineSignerAuto(
          BABYLON_CONFIG.chainId
        );
        const accounts = await signer.getAccounts();

        if (accounts.length > 0) {
          setWalletAddress(accounts[0].address);
          setIsConnected(true);
          loadBalances();
        }
      } catch (error) {
        console.log("Auto-connect failed:", error);
      }
    }
  };

  const connectWallet = async () => {
    if (typeof window === "undefined" || !window.keplr) {
      alert("Please install Keplr wallet extension");
      return;
    }

    try {
      await window.keplr.experimentalSuggestChain(BABYLON_CONFIG);
      await window.keplr.enable(BABYLON_CONFIG.chainId);

      const offlineSigner = await window.keplr.getOfflineSignerAuto(
        BABYLON_CONFIG.chainId
      );
      const accounts = await offlineSigner.getAccounts();

      if (accounts.length > 0) {
        setWalletAddress(accounts[0].address);
        setIsConnected(true);
        loadBalances();
        alert("Wallet connected successfully!");
      }
    } catch (error) {
      console.error("Failed to connect wallet:", error);
    }
  };

  const loadBalances = async () => {
    if (!isConnected || !walletAddress) return;

    try {
      setIsLoadingBalance(true);
      setBalanceError("");

      console.log("Loading balance for address:", walletAddress);

      try {
        const response = await fetch(
          `${BABYLON_CONFIG.rest}/cosmos/bank/v1beta1/balances/${walletAddress}`
        );

        if (!response.ok) {
          throw new Error(`API Error: ${response.status}`);
        }

        const data = await response.json();
        console.log("Balance API Response:", data);

        if (data.balances && data.balances.length > 0) {
          const bbnBalance = data.balances.find(
            (balance: any) => balance.denom === "ubbn"
          );

          if (bbnBalance) {
            const formattedBalance = (
              parseInt(bbnBalance.amount) / 1000000
            ).toFixed(6);
            setBabyBalance(formattedBalance);
            console.log("Found balance:", formattedBalance);
            return;
          }
        }

        setBabyBalance("0.000000");
        setBalanceError("No BBN tokens found in wallet");
      } catch (apiError) {
        console.error("REST API failed:", apiError);

        try {
          const altResponse = await fetch(
            `https://testnet.babylon.api.explorers.guru/api/v1/account/${walletAddress}`
          );

          if (altResponse.ok) {
            const altData = await altResponse.json();
            console.log("Alternative API Response:", altData);

            if (altData.balance) {
              const formattedBalance = (
                parseInt(altData.balance) / 1000000
              ).toFixed(6);
              setBabyBalance(formattedBalance);
              return;
            }
          }
        } catch (altError) {
          console.error("Alternative API failed:", altError);
        }

        // Method 3: Use Keplr to get balance
        try {
          if (window.keplr) {
            await window.keplr.enable(BABYLON_CONFIG.chainId);
            // This is a simplified approach - in real implementation you'd need proper RPC calls
            setBabyBalance("0.000000");
            setBalanceError(
              "Unable to fetch balance from APIs. Please check if you have BBN tokens or try refreshing."
            );
          }
        } catch (keplrError) {
          console.error("Keplr balance fetch failed:", keplrError);
          setBabyBalance("0.000000");
          setBalanceError("Failed to load balance from all sources");
        }
      }
    } catch (error) {
      console.error("Failed to load balance:", error);
      setBabyBalance("0.000000");
      setBalanceError("Network error loading balance");
    } finally {
      setIsLoadingBalance(false);
    }
  };

  const storeData = async () => {
    if (!dataToStore.trim()) {
      alert("Vui lòng nhập dữ liệu để lưu trữ");
      return;
    }

    if (!isConnected) {
      alert("Vui lòng kết nối ví trước");
      return;
    }

    if (typeof window === "undefined" || !window.keplr) {
      alert("Keplr wallet chưa được cài đặt");
      return;
    }

    try {
      setIsStoringData(true);
      // setStatusMessage("⏳ Đang lưu trữ dữ liệu...");
      // setTxHash("");

      // Kết nối với signing client
      const offlineSigner = await window?.keplr!.getOfflineSignerAuto(
        BABYLON_CONFIG.chainId
      );
      const client = await SigningCosmWasmClient.connectWithSigner(
        BABYLON_CONFIG.rpc,
        offlineSigner,
        { gasPrice: GasPrice.fromString("0.002ubbn") }
      );

      const encoder = new TextEncoder();
      const dataBytes = encoder.encode(dataToStore);
      const hexData = toHex(dataBytes);

      const executeMsg = {
        save_data: {
          data: hexData,
        },
      };

      const fee = {
        amount: [{ denom: "ubbn", amount: "5000" }],
        gas: "500000",
      };

      const result = await client.execute(
        walletAddress,
        CONTRACT_ADDRESS,
        executeMsg,
        fee,
        "Storing data on Babylon Genesis"
      );

      console.log("result.transactionHash", result.transactionHash);

      // setTxHash(result.transactionHash);
      // setStatusMessage(`✅ Dữ liệu đã được lưu thành công!`);

      const dataHashBytes = sha256(dataBytes);
      const hashHex = toHex(dataHashBytes);
      setDataHash(hashHex);
      console.log("hashHex", hashHex);

      setTimeout(() => {
        loadBalances();
      }, 2000);
    } catch (error) {
      console.error("Failed to store data:", error);
    } finally {
      setIsStoringData(false);
    }
  };

  const queryData = async () => {
    if (!dataHash.trim()) {
      alert("Vui lòng nhập hash dữ liệu để truy vấn");
      return;
    }

    if (typeof window === "undefined" || !window.keplr) {
      alert("Keplr wallet chưa được cài đặt");
      return;
    }

    try {
      setIsQueryingData(true);
      setStoredData(null);

      const offlineSigner = await window.keplr.getOfflineSignerAuto(
        BABYLON_CONFIG.chainId
      );
      const client = await SigningCosmWasmClient.connectWithSigner(
        BABYLON_CONFIG.rpc,
        offlineSigner
      );
      const queryMsg = {
        query_data: {
          data_hash: dataHash.toLowerCase(),
        },
      };

      const queryResult = await client.queryContractSmart(
        CONTRACT_ADDRESS,
        queryMsg
      );

      console.log("queryResult", queryResult);

      if (queryResult && queryResult.data) {
        let originalText = "";
        try {
          const hexData = queryResult.data.data;
          const dataBytes = fromHex(hexData);
          const decoder = new TextDecoder();
          originalText = decoder.decode(dataBytes);
        } catch (decodeError) {
          console.log("Could not decode data as text:", decodeError);
          originalText = "Binary data (không thể hiển thị dưới dạng text)";
        }

        const enrichedData = {
          ...queryResult,
          data: {
            ...queryResult.data,
            originalText: originalText,
          },
        };

        setStoredData(enrichedData);

        console.log("enrichedData", enrichedData);
      } else {
      }
    } catch (error) {
      console.error("Failed to query data:", error);
    } finally {
      setIsQueryingData(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-500 via-purple-600 to-purple-800">
      <div className="container mx-auto px-4 py-8 max-w-7xl">
        {/* Network Info */}
        <div className="bg-white/95 rounded-2xl p-6 mb-8 shadow-xl">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-center">
            <div>
              <div className="text-sm text-gray-600 mb-1">
                Connection Status
              </div>
              <div
                className={`font-bold ${
                  isConnected ? "text-green-600" : "text-red-600"
                }`}
              >
                {isConnected ? "Connected" : "Disconnected"}
              </div>
            </div>
            <div>
              <div className="text-sm text-gray-600 mb-1">Wallet Address</div>
              <div className="font-bold text-blue-600 text-xs">
                {isConnected ? walletAddress : "Not Connected"}
              </div>
            </div>
          </div>
        </div>

        <div className="grid lg:grid-cols-2 gap-8 mb-8">
          {/* Wallet Connection */}
          <div className="bg-white/95 rounded-2xl p-6 shadow-xl">
            <h2 className="text-2xl font-bold text-gray-800 mb-6 border-b pb-3">
              🔗 Wallet Connection
            </h2>

            <button
              onClick={connectWallet}
              disabled={isConnected}
              className={`w-full py-3 px-6 rounded-xl font-semibold text-white transition-all ${
                isConnected
                  ? "bg-gray-400 cursor-not-allowed"
                  : "bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 hover:shadow-lg transform hover:-translate-y-1"
              }`}
            >
              {isConnected ? "Connected" : "Connect Keplr Wallet"}
            </button>

            {isConnected && (
              <div className="mt-6 space-y-4">
                <div className="p-4 bg-gradient-to-r from-gray-50 to-gray-100 rounded-xl border-l-4 border-blue-500">
                  <div className="text-center">
                    <div className="text-sm text-gray-600 mb-1">
                      tBABY Balance
                    </div>
                    <div className="font-bold text-2xl text-gray-800 flex items-center justify-center gap-2">
                      {isLoadingBalance ? (
                        <div className="animate-spin rounded-full h-6 w-6 border-2 border-blue-600 border-t-transparent"></div>
                      ) : (
                        <>
                          {babyBalance} tBABY
                          <button
                            onClick={loadBalances}
                            className="p-1 hover:bg-gray-200 rounded-full transition-colors"
                            title="Refresh Balance"
                          >
                            🔄
                          </button>
                        </>
                      )}
                    </div>
                    {balanceError && (
                      <div className="text-xs text-red-600 mt-1 p-2 bg-red-50 rounded border">
                        {balanceError}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="bg-white/95 rounded-2xl p-6 shadow-xl">
            <h2 className="text-2xl font-bold text-gray-800 mb-6 border-b pb-3">
              📝 Storage Contract
            </h2>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Contract Address
                </label>
                <input
                  type="text"
                  readOnly
                  value={CONTRACT_ADDRESS}
                  placeholder={CONTRACT_ADDRESS}
                  className="w-full text-black p-3 border-2 border-gray-200 rounded-xl focus:border-blue-500 focus:ring-4 focus:ring-blue-100 transition-all outline-none text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Data to Store
                </label>
                <textarea
                  value={dataToStore}
                  onChange={(e) => setDataToStore(e.target.value)}
                  placeholder="Enter your data here..."
                  className="w-full text-black p-3 border-2 border-gray-200 rounded-xl focus:border-blue-500 focus:ring-4 focus:ring-blue-100 transition-all outline-none resize-none"
                />
              </div>

              <button
                onClick={storeData}
                // disabled={!isConnected || isStoringData}
                className={`w-full py-3 px-4 rounded-xl font-semibold text-white transition-all ${
                  !isConnected || isStoringData
                    ? "bg-gray-400 cursor-not-allowed"
                    : "bg-gradient-to-r from-purple-500 to-purple-600 hover:from-purple-600 hover:to-purple-700 hover:shadow-lg transform hover:-translate-y-1"
                }`}
              >
                {isStoringData ? (
                  <div className="flex items-center justify-center">
                    <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent mr-2"></div>
                    Storing...
                  </div>
                ) : (
                  "Store Data"
                )}
              </button>
            </div>
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-8">
          {/* Query Interface */}
          <div className="bg-white/95 rounded-2xl p-6 shadow-xl">
            <h2 className="text-2xl font-bold text-gray-800 mb-6 border-b pb-3">
              🔍 Query Stored Data
            </h2>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Data Hash
                </label>
                <input
                  type="text"
                  value={dataHash}
                  onChange={(e) => setDataHash(e.target.value)}
                  placeholder="Enter data hash to query..."
                  className="w-full text-black p-3 border-2 border-gray-200 rounded-xl focus:border-blue-500 focus:ring-4 focus:ring-blue-100 transition-all outline-none"
                />
              </div>

              <button
                onClick={queryData}
                disabled={!isConnected || isQueryingData}
                className={`w-full py-3 px-4 rounded-xl font-semibold text-white transition-all ${
                  !isConnected || isQueryingData
                    ? "bg-gray-400 cursor-not-allowed"
                    : "bg-gradient-to-r from-indigo-500 to-indigo-600 hover:from-indigo-600 hover:to-indigo-700 hover:shadow-lg transform hover:-translate-y-1"
                }`}
              >
                {isQueryingData ? (
                  <div className="flex items-center justify-center">
                    <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent mr-2"></div>
                    Querying...
                  </div>
                ) : (
                  "Query Data"
                )}
              </button>
            </div>
          </div>

          {/* Query Results */}
          <div className="bg-white/95 rounded-2xl p-6 shadow-xl">
            <h2 className="text-2xl font-bold text-gray-800 mb-6 border-b pb-3">
              📊 Query Results
            </h2>

            {storedData ? (
              <div className="space-y-4">
                <div className="p-4 bg-gradient-to-r from-green-50 to-blue-50 rounded-xl border border-green-200">
                  <h3 className="font-semibold text-gray-800 mb-2">
                    Stored Data:
                  </h3>
                  <p className="text-sm text-gray-700 bg-white p-2 rounded border">
                    {storedData?.data?.originalText}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div className="p-3 bg-gray-50 rounded-xl">
                    <div className="text-gray-600 mb-1">Finalized Status</div>
                    <div
                      className={`font-semibold ${
                        storedData?.finalized
                          ? "text-green-600"
                          : "text-orange-600"
                      }`}
                    >
                      {storedData.finalized ? "Finalized" : "Not Finalized"}
                    </div>
                  </div>

                  <div className="p-3 bg-gray-50 rounded-xl">
                    <div className="text-gray-600 mb-1">
                      Latest Finalized Epoch
                    </div>
                    <div className="font-semibold text-gray-800">
                      {storedData.latest_finalized_epoch}
                    </div>
                  </div>

                  <div className="p-3 bg-gray-50 rounded-xl">
                    <div className="text-gray-600 mb-1">BTC Height</div>
                    <div className="font-semibold text-gray-800">
                      {storedData.data.btc_height}
                    </div>
                  </div>

                  <div className="p-3 bg-gray-50 rounded-xl">
                    <div className="text-gray-600 mb-1">BTC Timestamp</div>
                    <div className="font-semibold text-gray-800">
                      {new Date(
                        parseInt(storedData.data.btc_timestamp) * 1000
                      ).toLocaleString()}
                    </div>
                  </div>
                </div>

                <div className="p-3 bg-blue-50 rounded-xl border border-blue-200">
                  <div className="text-sm text-gray-600 mb-1">
                    Saved at BTC Epoch:
                  </div>
                  <div className="font-semibold text-blue-800">
                    {storedData.data.saved_at_btc_epoch}
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-center py-8 text-gray-500">
                <div className="text-6xl mb-4">🔍</div>
                <p>
                  No data queried yet. Enter a hash and click &quot;Query
                  Data&quot; to see results.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
