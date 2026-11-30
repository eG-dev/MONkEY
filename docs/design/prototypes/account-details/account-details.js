function accountDetails() {
  const accountId = new URLSearchParams(location.search).get('account') ?? 'noah';
  const pageSize = 20;
  const prototypeNow = Proto.now();
  const clearAccountAssignments = id => {
    Proto.data.users.forEach(user => {
      user.accountIds = (user.accountIds ?? []).filter(assignedId => assignedId !== id);
    });
  };

  function reviewAccount(account, state) {
    const reviewStates = [
      'no-credit-this-month-planned-next',
      'credited-this-month-disabled-next',
      'credited-this-month-changed-next'
    ];

    if (!account || !reviewStates.includes(state)) {
      return account;
    }

    const reviewed = Proto.clone(account);
    const credited = state !== 'no-credit-this-month-planned-next';
    const nextEnabled = state !== 'credited-this-month-disabled-next';
    const nextAmount = state === 'credited-this-month-changed-next' ? 3000 : 2000;
    reviewed.allowance = { enabled: credited, amount: 2000 };
    reviewed.allowanceScheduled = { enabled: nextEnabled, amount: nextAmount, effectiveMonth: '2026-11' };
    reviewed.history = reviewed.history.filter(entry => entry.type !== 'allowance' || Proto.businessMonth(entry.at) < '2026-10');

    if (!reviewed.history.some(entry => entry.type === 'opening')) {
      reviewed.history.push({ at: '2026-09-01T08:00:00+02:00', type: 'opening', amount: 0, comment: '', by: 'Mara Example' });
    }

    if (credited) {
      reviewed.history.push({ at: '2026-10-01T00:00:00+02:00', type: 'allowance', amount: 2000, comment: '', by: 'automatic', allowanceMonth: '2026-10' });
    }

    return reviewed;
  }

  function formatMonth(month) {
    return new Intl.DateTimeFormat(Proto.prefs.language === 'de' ? 'de-DE' : 'en-US', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC'
    }).format(new Date(`${month}-01T12:00:00Z`));
  }

  return {
    page: 0,
    openingAmount: '',
    openingComment: '',
    openingError: '',
    openingSaveError: '',
    draft: { type: 'deposit', amount: '', comment: '' },

    get state() {
      return Proto.prefs.viewState;
    },
    get account() {
      return reviewAccount(Proto.account(accountId), this.state);
    },
    get members() {
      return this.state === 'no-members' || !this.account ? [] : Proto.membersForAccount(this.account);
    },
    get memberLoading() {
      return this.state === 'members-loading';
    },
    get memberLoadFailed() {
      return this.state === 'members-error';
    },
    get membersPanelVisible() {
      return this.memberLoadFailed || this.memberLoading || (this.state !== 'no-members' && Proto.data.users.some(user => user.role === 'Member'));
    },
    memberName(user) {
      const duplicate = Proto.data.users.some(other => other.role === 'Member'
        && other.id !== user.id
        && other.displayName.trim().toLowerCase() === user.displayName.trim().toLowerCase());
      return duplicate ? `${user.displayName} (${user.username})` : user.displayName;
    },
    get balance() {
      return this.account ? Proto.balance(this.account) : null;
    },
    get initialized() {
      return this.balance !== null;
    },
    get retired() {
      return Boolean(this.account?.purgeAtUtc);
    },
    get editable() {
      return Proto.isManager() && !this.retired;
    },
    get allowance() {
      const account = this.account;

      if (!account) {
        return null;
      }

      const status = Proto.allowanceStatus(account);
      const scheduled = account.allowanceScheduled;
      const result = {
        status,
        scheduled,
        retired: Boolean(account.purgeAtUtc),
        title: 'allowanceDisabled',
        amount: 0,
        message: '',
        messageAmount: null,
        currentAmount: null
      };

      if (status.configured) {
        result.title = result.retired ? 'allowancePaused' : 'allowanceActive';
        result.amount = status.amount;
      }

      if (scheduled) {
        const month = formatMonth(scheduled.effectiveMonth ?? '2026-11');

        if (scheduled.enabled) {
          result.title = result.retired ? 'allowancePaused' : 'allowanceScheduledTitle';
          result.amount = scheduled.amount;
          result.message = result.retired ? 'allowanceSavedFrom' : 'allowanceStarts';
          result.messageAmount = month;
          result.currentAmount = status.configured ? status.amount : null;
        } else if (status.configured) {
          result.title = 'allowanceStops';
          result.messageAmount = month;
          result.currentAmount = status.amount;
        }
      }

      return result;
    },
    get historyEntries() {
      return this.account
        ? [...this.account.history].sort((first, second) => new Date(second.at) - new Date(first.at))
        : [];
    },
    get historyPages() {
      return Math.ceil(this.historyEntries.length / pageSize);
    },
    get currentPage() {
      return Math.min(this.page, Math.max(0, this.historyPages - 1));
    },
    get visibleHistory() {
      const start = this.currentPage * pageSize;
      return this.historyEntries.slice(start, start + pageSize);
    },
    get creditRuns() {
      const account = this.account;

      if (!account) {
        return [];
      }

      const reviewState = this.state;
      const status = Proto.allowanceStatus(account);
      const credited = [...account.history]
        .filter(entry => entry.type === 'allowance')
        .sort((first, second) => new Date(second.at) - new Date(first.at));
      const runs = reviewState === 'no-credits'
        ? []
        : credited.map((entry, index) => {
          const month = reviewState === 'credit-catch-up' && index === 0
            ? '2026-09'
            : entry.allowanceMonth ?? Proto.businessMonth(entry.at);
          return {
            type: 'credited',
            month,
            date: Proto.date(entry.at),
            amount: entry.amount,
            forMonth: month !== Proto.businessMonth(entry.at)
          };
        });

      if (reviewState === 'credit-catch-up' && runs.length > 1) {
        const duplicate = runs.findIndex((run, index) => index > 0 && run.month === runs[0].month);

        if (duplicate !== -1) {
          runs.splice(duplicate, 1);
        }
      }

      const fixtureFailed = reviewState === 'normal' && status.configured && !status.credited && status.failed;

      if (fixtureFailed || ['credit-pending', 'credit-failed', 'credit-failure-detail'].includes(reviewState)) {
        const failed = reviewState !== 'credit-pending';
        const month = fixtureFailed ? account.allowance.failedPeriod : '2026-11';
        runs.push({
          type: failed ? 'failed' : 'pending',
          month,
          amount: account.allowance.amount > 0 ? account.allowance.amount : 500,
          statusKey: account.purgeAtUtc
            ? (failed ? 'creditFailedAmountPaused' : 'creditPendingAmountPaused')
            : (failed ? 'creditFailedAmount' : 'creditPendingAmount'),
          reasonKey: reviewState === 'credit-failure-detail'
            ? 'creditFailureExample'
            : account.purgeAtUtc ? 'creditStoragePaused' : 'creditStorageFailed',
          attempts: 2,
          date: Proto.date(`${month}-01T00:03:00Z`)
        });
      }

      return runs.sort((first, second) => second.month.localeCompare(first.month)).slice(0, 3);
    },

    retry() {
      Proto.savePrefs({ viewState: 'normal' });
    },
    retryMembers() {
      Proto.savePrefs({ viewState: 'normal' });
    },
    refresh() {
      this.page = 0;
    },
    previousPage() {
      this.page = Math.max(0, this.currentPage - 1);
      this.scrollToHistory();
    },
    nextPage() {
      this.page = Math.min(this.historyPages - 1, this.currentPage + 1);
      this.scrollToHistory();
    },
    scrollToHistory() {
      document.getElementById('history-title')?.scrollIntoView();
    },
    openAssignMembers() {
      if (!Proto.isManager() || this.retired) {
        return;
      }

      const account = this.account;
      const reviewState = this.state;
      const dialog = Proto.dialog({
        title: Proto.t('assignMembersNamed', { name: account.name }),
        template: 'account-members-template',
        scope: {
          reviewState,
          selectedIds: this.members.map(user => user.id),
          loading: true,
          ready: false,
          saving: false,
          error: '',
          get candidates() {
            return ['no-members', 'no-active-accounts'].includes(this.reviewState) ? [] : Proto.data.users
              .filter(user => user.role === 'Member')
              .sort((first, second) => first.displayName.localeCompare(second.displayName));
          },
          candidateLabel(user) {
            return user.status === 'disabled'
              ? `${user.displayName} (${Proto.t('disabled')})`
              : user.displayName;
          },
          async load() {
            this.loading = true;
            this.ready = false;
            this.error = '';

            if (this.reviewState === 'dialog-loading') {
              return;
            }

            await new Promise(resolve => setTimeout(resolve, 200));

            if (!this.$el.isConnected) {
              return;
            }

            if (this.reviewState === 'dialog-error') {
              this.loading = false;
              this.error = 'membersLoadFailed';
              return;
            }

            this.loading = false;
            this.ready = true;
          },
          async submit() {
            if (!this.ready || this.saving) {
              return;
            }

            this.saving = true;
            this.error = '';

            try {
              await Proto.request();

              const selectedMembers = Proto.data.users.filter(user => this.selectedIds.includes(user.id));
              if (this.reviewState === 'not-member' || selectedMembers.some(user => user.role !== 'Member')) {
                this.error = 'assignmentsNotMember';
                this.ready = false;
                return;
              }

              if (this.reviewState === 'unavailable' || account.purgeAtUtc) {
                this.error = 'assignmentUnavailable';
                this.ready = false;
                return;
              }

              Proto.data.users.filter(user => user.role === 'Member').forEach(user => {
                const ids = new Set(user.accountIds ?? []);

                if (this.selectedIds.includes(user.id)) {
                  ids.add(account.id);
                } else {
                  ids.delete(account.id);
                }

                user.accountIds = [...ids];
              });
              Proto.saveData();
              this.close();
              Proto.toast(Proto.t('membersSaved', { name: account.name }));
            } catch {
              this.error = 'saveFailed';
            } finally {
              this.saving = false;
            }
          },
          reload() {
            this.reviewState = 'normal';
            this.load();
          }
        }
      });
      dialog.classList.add('assignment-dialog');
      dialog.addEventListener('cancel', event => {
        if (window.Alpine.$data(dialog).saving) {
          event.preventDefault();
        }
      });
      window.Alpine.$data(dialog).load();
    },
    removeMember(member) {
      const account = this.account;
      Proto.dialog({
        title: Proto.t('removeMember'),
        template: 'account-member-remove-template',
        scope: {
          memberName: this.memberName(member),
          error: '',
          saving: false,
          async submit() {
            this.saving = true;
            this.error = '';

            try {
              await Proto.request();
              const currentMember = Proto.data.users.find(user => user.id === member.id);

              if (currentMember?.role !== 'Member' || account.purgeAtUtc) {
                this.error = 'assignmentUnavailable';
                this.saving = false;
                return;
              }

              currentMember.accountIds = (currentMember.accountIds ?? []).filter(id => id !== account.id);
              Proto.saveData();
              this.close();
              Proto.toast(Proto.t('memberRemoved', { name: this.memberName, account: account.name }));
            } catch {
              this.error = 'saveFailed';
              this.saving = false;
            }
          }
        }
      });
    },
    openRename() {
      const account = this.account;
      const page = this;
      const dialog = Proto.dialog({
        title: Proto.t('editNamed', { name: account.name }),
        template: 'account-rename-template',
        scope: {
          name: account.name,
          error: '',
          saving: false,
          async submit() {
            const name = this.name.trim();
            const taken = Proto.data.accounts.some(item => item.id !== account.id && item.name.toLowerCase() === name.toLowerCase());
            this.error = !name || name.length > 40 ? Proto.t('nameInvalid') : taken ? Proto.t('nameTaken') : '';

            if (this.error) {
              this.$refs.name.focus();
              return;
            }

            this.saving = true;

            try {
              await Proto.request();
              account.name = name;
              Proto.saveData();
              this.close();
              page.refresh();
              Proto.toast(Proto.t('nameSaved', { name }));
            } catch {
              this.error = Proto.t('saveFailed');
              this.saving = false;
            }
          }
        }
      });
      dialog.querySelector('#account-name').focus();
    },
    openDelete() {
      const account = this.account;
      Proto.dialog({
        title: Proto.t('deleteAccount'),
        template: 'account-delete-template',
        scope: {
          name: account.name,
          error: '',
          saving: false,
          async submit() {
            this.saving = true;
            this.error = '';

            try {
              await Proto.request();
              const hasActivity = account.history.some(entry => ['deposit', 'withdrawal', 'allowance'].includes(entry.type));

              if (hasActivity) {
                account.purgeAtUtc = new Date(prototypeNow.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
                const status = Proto.allowanceStatus(account);
                const currentMonth = Proto.businessMonth(prototypeNow);
                const completedMonths = new Set([
                  ...(account.droppedAllowanceMonths ?? []),
                  ...account.history
                    .filter(entry => entry.type === 'allowance')
                    .map(entry => entry.allowanceMonth ?? Proto.businessMonth(entry.at))
                ]);
                const failedPeriod = account.allowance.failedPeriod;
                const missedMonths = failedPeriod && !completedMonths.has(failedPeriod) ? [failedPeriod] : [];

                if (status.configured && !status.credited && !completedMonths.has(currentMonth) && !missedMonths.includes(currentMonth)) {
                  missedMonths.push(currentMonth);
                }

                account.missedAllowanceMonths = missedMonths.map(month => ({ month, amount: account.allowance.amount }));
              } else {
                Proto.data.accounts = Proto.data.accounts.filter(item => item.id !== account.id);
              }

              clearAccountAssignments(account.id);
              Proto.saveData();
              this.close();
              location.href = '../accounts/index.html';
            } catch {
              this.error = Proto.t('saveFailed');
              this.saving = false;
            }
          }
        }
      });
    },
    openReactivate() {
      const account = this.account;
      const outstanding = account.missedAllowanceMonths ?? [];
      const expired = new Date(account.purgeAtUtc) <= prototypeNow;
      Proto.dialog({
        title: Proto.t('reactivate'),
        template: 'account-reactivate-template',
        scope: {
          name: account.name,
          expired,
          hasOutstanding: outstanding.length > 0,
          policy: '',
          error: '',
          saving: false,
          async submit() {
            if (this.hasOutstanding && !this.policy) {
              this.error = Proto.t('chooseMissed');
              document.getElementById('credit-missed').focus();
              return;
            }

            this.saving = true;

            try {
              await Proto.request();

              if (this.policy === 'credit') {
                outstanding.forEach(item => account.history.push({
                  at: prototypeNow.toISOString(),
                  type: 'allowance',
                  amount: item.amount,
                  allowanceMonth: item.month,
                  by: 'automatic'
                }));
              } else if (this.policy === 'drop') {
                account.droppedAllowanceMonths = [
                  ...new Set([...(account.droppedAllowanceMonths ?? []), ...outstanding.map(item => item.month)])
                ];
              }

              const failedPeriod = account.allowance.failedPeriod;
              const failedPeriodResolved = failedPeriod && (
                outstanding.some(item => item.month === failedPeriod)
                || (account.droppedAllowanceMonths ?? []).includes(failedPeriod)
                || account.history.some(entry => entry.type === 'allowance'
                  && (entry.allowanceMonth ?? Proto.businessMonth(entry.at)) === failedPeriod)
              );

              if (failedPeriodResolved) {
                delete account.allowance.failedPeriod;
              }

              delete account.purgeAtUtc;
              delete account.missedAllowanceMonths;
              Proto.saveData();
              this.close();
              Proto.toast(Proto.t('reactivated', { name: account.name }));
            } catch {
              this.error = Proto.t('saveFailed');
              this.saving = false;
            }
          }
        }
      });

    },
    openImage() {
      const account = this.account;
      Proto.dialog({
        title: Proto.t('accountImage'),
        template: 'account-image-template',
        scope: {
          name: account.name,
          image: account.image ?? null,
          saving: false,
          error: '',
          get preview() {
            return { name: this.name, image: this.image };
          },
          async chooseImage(event) {
            const [file] = event.target.files;

            if (!file) {
              return;
            }

            const reader = new FileReader();
            reader.addEventListener('load', () => {
              this.image = reader.result;
            });
            reader.readAsDataURL(file);
          },
          removeImage() {
            this.image = null;
            this.$refs.file.value = '';
          },
          async submit() {
            this.saving = true;
            this.error = '';

            try {
              await Proto.request();
              account.image = this.image;
              Proto.saveData();
              this.close();
              Proto.toast(Proto.t('imageSaved', { name: account.name }));
            } catch {
              this.error = Proto.t('saveFailed');
              this.saving = false;
            }
          }
        }
      }).querySelector('#image-input').focus();
    },
    openAllowance() {
      const account = this.account;
      const latest = account.allowanceScheduled ?? account.allowance;
      Proto.dialog({
        title: Proto.t('setAllowance'),
        template: 'account-allowance-template',
        scope: {
          enabled: latest.enabled,
          amount: latest.amount ? (latest.amount / 100).toFixed(2) : '',
          error: '',
          saving: false,
          async submit() {
            const minor = this.enabled ? Proto.parseAmount(this.amount) : latest.amount;

            if (this.enabled && (minor === null || minor === 0)) {
              this.error = Proto.t('allowanceInvalid');
              this.$refs.amount.focus();
              return;
            }

            this.saving = true;
            this.error = '';

            try {
              await Proto.request();
              account.allowanceScheduled = { enabled: this.enabled, amount: minor };
              Proto.saveData();
              this.close();
              Proto.toast(Proto.t(this.enabled ? 'allowanceSaved' : 'allowanceOff', { name: account.name }));
            } catch {
              this.error = Proto.t('saveFailed');
              this.saving = false;
            }
          }
        }
      }).querySelector('#allowance-enabled').focus();
    },
    openTransaction() {
      const account = this.account;
      const page = this;
      const dialog = Proto.dialog({
        title: Proto.t('recordTransaction'),
        template: 'account-transaction-template',
        scope: {
          draft: this.draft,
          error: '',
          saving: false,
          submitLabel() {
            return Proto.t(this.draft.type === 'deposit' ? 'recordDeposit' : 'recordWithdrawal');
          },
          async submit() {
            const minor = Proto.parseAmount(this.draft.amount);

            if (minor === null || minor === 0) {
              this.error = Proto.t('amountInvalid');
              this.$refs.amount.focus();
              return;
            }

            this.saving = true;
            this.error = '';

            try {
              await Proto.request();
              const signed = this.draft.type === 'withdrawal' ? -minor : minor;
              account.history.push({
                at: new Date().toISOString(),
                type: this.draft.type,
                amount: signed,
                comment: this.draft.comment.trim(),
                by: Proto.currentUser().displayName
              });
              Proto.saveData();
              const { type } = this.draft;
              this.draft.amount = '';
              this.draft.comment = '';
              this.close();
              page.page = 0;
              Proto.toast(Proto.t(type === 'deposit' ? 'deposited' : 'withdrawn', {
                amount: Proto.money(minor, { signed: false }).text,
                name: account.name
              }));
            } catch {
              this.error = Proto.t('saveFailed');
              this.saving = false;
            }
          }
        }
      });
      dialog.querySelector('#transaction-amount').focus();
    },
    submitOpening() {
      const account = this.account;
      const amount = Proto.parseAmount(this.openingAmount, { signed: true });

      if (amount === null) {
        this.openingSaveError = '';
        this.openingError = Proto.t('openingInvalid');
        document.getElementById('opening-amount').focus();
        return;
      }

      this.openingError = '';
      this.openingSaveError = '';
      const page = this;
      Proto.dialog({
        title: Proto.t('confirmOpeningTitle'),
        template: 'account-opening-confirm-template',
        scope: {
          amount,
          name: account.name,
          saving: false,
          error: '',
          async submit() {
            this.saving = true;

            try {
              await Proto.request();
              account.history.push({
                at: new Date().toISOString(),
                type: 'opening',
                amount: this.amount,
                comment: page.openingComment.trim(),
                by: Proto.currentUser().displayName
              });
              Proto.saveData();
              this.close();
              page.openingAmount = '';
              page.openingComment = '';
              page.openingError = '';
              page.openingSaveError = '';
              Proto.toast(Proto.t('openingPosted'));
            } catch {
              this.close();
              page.openingSaveError = Proto.t('saveFailed');
            }
          }
        }
      }).querySelector('#confirm-opening').focus();
    }
  };
}
