import { Component, OnInit, Injectable, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Observable, forkJoin, of } from 'rxjs';
import { map, switchMap, catchError } from 'rxjs/operators';

// --- INTERFACES ---
export interface StockItem {
  ticker: string;
  empresa: string;
  dataCompra: string;
  quantidade: number;
  precoCompra: number;
}

export interface StockPortfolioResult extends StockItem {
  totalCompra: number;
  cotacaoAtual: number;
  valorAtual: number;
  variacaoPercentual: number;
}

interface FinnhubQuote {
  c: number;
}

// --- SERVIÇO ---
@Injectable({
  providedIn: 'root'
})
export class StockService {
  private apiKey = 'd83eg69r01qjsh1l8tfgd83eg69r01qjsh1l8tg0';
  private apiUrl = 'https://finnhub.io/api/v1/quote';

  constructor(private http: HttpClient) {}

  getPortfolioData(): Observable<StockItem[]> {
    const dadosLocais: StockItem[] = [
      {
        "ticker": "MSFT",
        "empresa": "Microsoft Corporation",
        "dataCompra": "2023-11-15",
        "quantidade": 10,
        "precoCompra": 360.50
      },
      {
        "ticker": "TSLA",
        "empresa": "Tesla, Inc.",
        "dataCompra": "2024-01-10",
        "quantidade": 15,
        "precoCompra": 215.20
      },
      {
        "ticker": "AAPL",
        "empresa": "Apple Inc.",
        "dataCompra": "2023-05-22",
        "quantidade": 8,
        "precoCompra": 175.00
      }
    ];
    return of(dadosLocais);
  }

  getCotacao(ticker: string): Observable<number> {
    const url = `${this.apiUrl}?symbol=${ticker}&token=${this.apiKey}`;
    return this.http.get<FinnhubQuote>(url).pipe(
      map(res => {
        if (!res || res.c === 0) {
          return this.getPrecoSimulado(ticker);
        }
        return res.c;
      }),
      catchError(() => {
        console.warn(`API falhou para o ticker ${ticker}. A usar cotação simulada.`);
        return of(this.getPrecoSimulado(ticker));
      })
    );
  }

  private getPrecoSimulado(ticker: string): number {
    if (ticker === 'MSFT') return 420.25;
    if (ticker === 'TSLA') return 175.40;
    if (ticker === 'AAPL') return 185.30;
    return 100.00;
  }

  get carteiraCompleta(): Observable<StockPortfolioResult[]> {
    return this.getPortfolioData().pipe(
      switchMap((itens: StockItem[]) => {
        if (!itens || itens.length === 0) return of([]);

        const pedidosMapeados = itens.map(item =>
          this.getCotacao(item.ticker).pipe(
            map((cotacao: number): StockPortfolioResult => {
              const totalCompra = item.quantidade * item.precoCompra;
              const valorAtual = item.quantidade * cotacao;
              const variacaoPercentual = totalCompra > 0 
                ? ((valorAtual - totalCompra) / totalCompra) * 100 
                : 0;

              return {
                ...item,
                totalCompra,
                cotacaoAtual: cotacao,
                valorAtual,
                variacaoPercentual
              };
            })
          )
        );
        return forkJoin(pedidosMapeados);
      })
    );
  }
}

// --- COMPONENTE PRINCIPAL ---
@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './app.html',
  styleUrls: ['./app.css']
})
export class AppComponent implements OnInit {
  titlo = 'Monitorização de Carteira de Ações';
  listaAcoes: StockPortfolioResult[] = [];
  
  totalInvestidoGlobal = 0;
  valorAtualGlobal = 0;
  variacaoGlobal = 0;
  carregando = true;

  constructor(private stockService: StockService, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    this.carregarDados();
  }

  carregarDados(): void {
    this.carregando = true;
    this.cdr.detectChanges();

    this.stockService.carteiraCompleta.subscribe({
      next: (dados) => {
        this.listaAcoes = dados;
        this.calcularTotaisGlobais();
        this.carregando = false;
        this.cdr.detectChanges(); 
      },
      error: (err) => {
        console.error('Erro geral na aplicação:', err);
        this.carregando = false;
        this.cdr.detectChanges();
      }
    });
  }

  calcularTotaisGlobais(): void {
    this.totalInvestidoGlobal = this.listaAcoes.reduce((acc, item) => acc + item.totalCompra, 0);
    this.valorAtualGlobal = this.listaAcoes.reduce((acc, item) => acc + item.valorAtual, 0);
    
    if (this.totalInvestidoGlobal > 0) {
      this.variacaoGlobal = ((this.valorAtualGlobal - this.totalInvestidoGlobal) / this.totalInvestidoGlobal) * 100;
    } else {
      this.variacaoGlobal = 0;
    }
  } // <-- A chaveta que faltava e causava o TS1005 está aqui!

  getClasseVariacao(valor: number): string {
    if (valor > 0) return 'positivo';
    if (valor < 0) return 'negativo';
    return 'neutro';
  }
}