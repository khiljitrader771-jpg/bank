import { useEffect, useState } from 'react';
import { AccountsView } from './components/AccountsView';
import { BeneficiariesView } from './components/BeneficiariesView';
import { CardsView } from './components/CardsView';
import { DepositModal } from './components/DepositModal';
import { DeveloperApiView } from './components/DeveloperApiView';
import { LedgerView } from './components/LedgerView';
import { OverviewView } from './components/OverviewView';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { TransactionDrawer } from './components/TransactionDrawer';
import { WireTransferView } from './components/WireTransferView';
import { useBankingStore } from './hooks/useBankingStore';
import { Beneficiary, NavSection, Transaction } from './types/banking';

export default function App() {
  const {
    accounts,
    transactions,
    beneficiaries,
    cards,
    externalBanks,
    apiKeys,
    gatewayConfigured,
    sendWire,
    settleTransaction,
    reverseTransaction,
    depositFunds,
    convertCurrency,
    addBeneficiary,
    deleteBeneficiary,
    toggleCardFreeze,
    updateCardLimit,
    simulateCardSpend,
    resetSandbox,
    createApiKey,
    toggleApiKey,
    revokeApiKey,
    addExternalBank,
    deleteExternalBank,
    executeApiPayout,
  } = useBankingStore();

  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [isDark, setIsDark] = useState(true);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [selectedTxId, setSelectedTxId] = useState<string | null>(null);
  const [depositModalAccountId, setDepositModalAccountId] = useState<string | null | undefined>(undefined);
  const [preselectedBeneficiary, setPreselectedBeneficiary] = useState<Beneficiary | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [isDark]);

  const clearingCount = transactions.filter((tx) => tx.status === 'Clearing').length;
  const selectedTransaction: Transaction | null =
    transactions.find((tx) => tx.id === selectedTxId) || null;

  const handleNewWire = () => {
    setPreselectedBeneficiary(null);
    setActiveSection('wire');
  };

  const handleSendWireTo = (ben: Beneficiary) => {
    setPreselectedBeneficiary(ben);
    setActiveSection('wire');
  };

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        clearingCount={clearingCount}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        onResetSandbox={() => {
          resetSandbox();
          setSelectedTxId(null);
        }}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          activeSection={activeSection}
          isDark={isDark}
          onToggleTheme={() => setIsDark((prev) => !prev)}
          onNewWire={handleNewWire}
          onOpenMobileNav={() => setMobileNavOpen(true)}
        />

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto">
          {activeSection === 'overview' && (
            <OverviewView
              accounts={accounts}
              transactions={transactions}
              onNavigate={setActiveSection}
              onSelectTransaction={(tx) => setSelectedTxId(tx.id)}
              onOpenDeposit={(accId) => setDepositModalAccountId(accId ?? null)}
            />
          )}

          {activeSection === 'wire' && (
            <WireTransferView
              accounts={accounts}
              beneficiaries={beneficiaries}
              preselectedBeneficiary={preselectedBeneficiary}
              onSendWire={sendWire}
              onInspectTransaction={(tx) => setSelectedTxId(tx.id)}
            />
          )}

          {activeSection === 'accounts' && (
            <AccountsView
              accounts={accounts}
              onOpenDeposit={(accId) => setDepositModalAccountId(accId)}
              onConvertCurrency={convertCurrency}
            />
          )}

          {activeSection === 'ledger' && (
            <LedgerView
              transactions={transactions}
              onSelectTransaction={(tx) => setSelectedTxId(tx.id)}
              onSettle={settleTransaction}
              onReverse={reverseTransaction}
            />
          )}

          {activeSection === 'beneficiaries' && (
            <BeneficiariesView
              beneficiaries={beneficiaries}
              onAddBeneficiary={addBeneficiary}
              onDeleteBeneficiary={deleteBeneficiary}
              onSendWireTo={handleSendWireTo}
            />
          )}

          {activeSection === 'cards' && (
            <CardsView
              cards={cards}
              onToggleFreeze={toggleCardFreeze}
              onUpdateLimit={updateCardLimit}
              onSimulateSpend={simulateCardSpend}
            />
          )}

          {activeSection === 'developer' && (
            <DeveloperApiView
              accounts={accounts}
              apiKeys={apiKeys}
              externalBanks={externalBanks}
              gatewayConfigured={gatewayConfigured}
              onCreateApiKey={createApiKey}
              onToggleApiKey={toggleApiKey}
              onRevokeApiKey={revokeApiKey}
              onAddExternalBank={addExternalBank}
              onDeleteExternalBank={deleteExternalBank}
              onExecuteApiPayout={executeApiPayout}
              onInspectTransaction={(tx) => setSelectedTxId(tx.id)}
            />
          )}
        </main>
      </div>

      {depositModalAccountId !== undefined && (
        <DepositModal
          accounts={accounts}
          initialAccountId={depositModalAccountId || undefined}
          onClose={() => setDepositModalAccountId(undefined)}
          onDeposit={depositFunds}
        />
      )}

      <TransactionDrawer
        transaction={selectedTransaction}
        onClose={() => setSelectedTxId(null)}
        onSettle={settleTransaction}
        onReverse={reverseTransaction}
      />
    </div>
  );
}
