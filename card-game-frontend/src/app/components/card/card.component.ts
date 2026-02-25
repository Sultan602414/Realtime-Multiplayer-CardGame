import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
    selector: 'app-card',
    standalone: true,
    imports: [CommonModule],
    template: `
    <div class="playing-card" 
         [class.red]="isRed" 
         [class.black]="!isRed"
         [class.selected]="selected"
         [class.played]="played"
         (click)="onCardClick()">
      <div class="card-inner">
        <div class="card-value">{{ value }}</div>
        <div class="card-suit">{{ suit }}</div>
      </div>
    </div>
  `,
    styles: [`
    .playing-card {
      width: 70px;
      height: 100px;
      background: white;
      border-radius: 8px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 1.1rem;
      font-weight: 700;
      box-shadow: 0 4px 12px rgba(0,0,0,0.3);
      cursor: pointer;
      transition: all 0.2s ease;
      position: relative;
      color: #1a1a1a;
      border: 1px solid rgba(0,0,0,0.1);
      user-select: none;
    }

    .card-inner {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
    }

    .card-value {
      font-size: 1.4rem;
      line-height: 1;
    }

    .card-suit {
      font-size: 1.6rem;
      line-height: 1;
    }

    .playing-card.red { color: #dc2626; }
    .playing-card.black { color: #111; }

    .playing-card:hover {
      transform: translateY(-12px) scale(1.05);
      box-shadow: 0 12px 28px rgba(0,0,0,0.4), 0 0 12px rgba(59,130,246,0.3);
      z-index: 10;
    }

    .playing-card.selected {
      transform: translateY(-16px) scale(1.08);
      box-shadow: 0 12px 28px rgba(0,0,0,0.4), 0 0 20px rgba(59,130,246,0.6);
      border-color: #3b82f6;
      z-index: 11;
    }

    .playing-card.played {
      opacity: 0.6;
      cursor: default;
      transform: none !important;
    }
  `]
})
export class CardComponent {
    @Input() cardString: string = ''; // Format: "A♠", "10♥", etc.
    @Input() selected: boolean = false;
    @Input() played: boolean = false;
    @Output() cardSelect = new EventEmitter<string>();

    get value(): string {
        return this.cardString.slice(0, -1);
    }

    get suit(): string {
        return this.cardString.slice(-1);
    }

    get isRed(): boolean {
        return this.suit === '♥' || this.suit === '♦';
    }

    onCardClick() {
        if (!this.played) {
            this.cardSelect.emit(this.cardString);
        }
    }
}
