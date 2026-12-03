import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TodoFilter } from '@angular-workshop/shared/models';
import { TagsStore } from '../../core/tags-store';
import { TodoStore } from '../../store/todo-store';
import { TodoItem } from './todo-item';

const FILTERS: readonly { value: TodoFilter; label: string }[] = [
  { value: 'all', label: 'Toutes' },
  { value: 'active', label: 'À faire' },
  { value: 'done', label: 'Terminées' },
];

/**
 * Liste : aucun subscribe, aucun `async` pipe. Le template lit directement
 * les signals du store (`status()`, `filtered()`) et du `httpResource` des tags.
 */
@Component({
  selector: 'zl-todo-list',
  imports: [RouterLink, TodoItem],
  templateUrl: './todo-list.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TodoList {
  protected readonly store = inject(TodoStore);
  protected readonly tags = inject(TagsStore);
  protected readonly filters = FILTERS;
  protected reloaded = false;

  private readonly clearDoneButton =
    viewChild.required<ElementRef<HTMLButtonElement>>('clearDoneButton');
  private readonly confirmDialog =
    viewChild.required<ElementRef<HTMLDialogElement>>('confirmDialog');

  protected readonly confirmText = computed(() => {
    const count = this.store.doneCount();
    return count > 1
      ? `${count} tâches terminées seront supprimées définitivement.`
      : 'La tâche terminée sera supprimée définitivement.';
  });

  /** Texte de la région `role="status"` : annoncé par les lecteurs d'écran. */
  protected readonly bulkStatus = computed(() => {
    const result = this.store.bulkRemoval();
    if (!result) return '';
    const removed =
      result.removed > 1
        ? `${result.removed} tâches terminées supprimées.`
        : result.removed === 1
          ? '1 tâche terminée supprimée.'
          : 'Aucune tâche supprimée.';
    return result.failed
      ? `${removed} ${result.failed} suppression${result.failed > 1 ? 's' : ''} en échec.`
      : removed;
  });

  constructor() {
    // Le store est global : on n'affiche pas le bilan d'une visite précédente.
    this.store.clearBulkRemoval();
  }

  /**
   * `<dialog>` natif ouvert en modal : le focus entre dans la boîte, Échap annule
   * et le navigateur rend le focus au bouton à la fermeture.
   */
  protected askClearDone(): void {
    if (!this.store.canRemoveCompleted()) return;
    const dialog = this.confirmDialog().nativeElement;
    dialog.returnValue = '';
    dialog.showModal();
  }

  protected onConfirmClosed(): void {
    this.clearDoneButton().nativeElement.focus();
    if (this.confirmDialog().nativeElement.returnValue === 'confirm') {
      this.store.removeCompleted();
    }
  }

  protected onSearch(event: Event): void {
    this.store.setSearch((event.target as HTMLInputElement).value);
  }

  protected reload(): void {
    this.store.clearBulkRemoval();
    this.store.load();
    this.reloaded = true;
    setTimeout(() => (this.reloaded = false), 2000);
  }
}
