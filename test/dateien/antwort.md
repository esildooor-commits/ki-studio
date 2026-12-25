Gerne, hier ist die **Berechnung** zum Schutzleiterwiderstand:

## Formeln

Nach dem ohmschen Gesetz gilt $U = R \cdot I$, also $R = \frac{U}{I}$ mit $R \le 0,3\,\Omega$.

$$R = \frac{\rho \cdot l}{A} = \frac{0,0178\,\frac{\Omega\,\text{mm}^2}{\text{m}} \cdot 48\,\text{m}}{1,5\,\text{mm}^2} \approx 0,57\,\Omega$$

\[ x_{1,2} = -\frac{p}{2} \pm \sqrt{\left(\frac{p}{2}\right)^2 - q} \]

Im Text: 10^-3 m^2, U_N = 230 V, H_2O, 5 * 3 * 2 = 30, 1.250,50 € und 5 $ bis 10 $.

## Messwerte

| Anlage | Prüfung | Messwert | Grenzwert | Ergebnis |
|---|---|---|---|---|
| Presse 12 | Schutzleiterwiderstand | 0,18 Ω | ≤ 0,3 Ω | ✅ bestanden |
| Säge 4 | Isolationswiderstand<br>gegen Erde | 0,42 MΩ | ≥ 1 MΩ | ❌ Mangel |
| Kompressor K-47 | Auslösezeit $t_A$ | 28 ms | $\le 300$ ms | ✅ bestanden |

| Jahr | Prüfungen | Quote |
|---|---:|---:|
| 2024 | 1.204 | 97,5 % |
| 2025 | 98 | 8,25 % |

## Ablauf

1. **Besichtigen**
   - Abdeckung vorhanden?
   - Kennzeichnung lesbar?
     - auch im Verteilerschrank

2. **Messen**

   Zuerst den Schutzleiter, dann die Isolation.

   ```python
   r = u / i  # Ohm
   print(f"{r:.2f}")
   ```

3. **Protokoll** schreiben
- [x] Messgerät geprüft
- [ ] Unterschrift fehlt

24. Dezember 2026 war die letzte Prüfung.

> **Hinweis:** Bei 0,42 MΩ ist die Anlage *nicht* in Ordnung → sofort melden.

Schutzleiterwiderstandsmessungen und Isolationsfehlersuchgeräte sind lange Wörter, die eine Zeile auf dem Handy oft nur halb füllen, wenn sie nicht getrennt werden.
