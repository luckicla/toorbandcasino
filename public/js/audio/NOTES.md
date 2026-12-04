# Banda sonora: lo aprendido (antes de componer)

1. **Balatro**: sus 5 temas (principal, tienda, sobres de tarot/planeta, ciega jefe) duran lo mismo, 4:01 (vgmdb), porque son mezclas de la MISMA pieza que suenan sincronizadas y el juego las cruza. Aquí igual: 6 escenas = 6 arreglos de una pieza (88 BPM, Re menor, AABA de 32 compases); el cambio entra en el siguiente compás fundiendo nivel y filtro por bus; las capas comunes siguen.
2. Es música continua y en bucle largo (Kamp, Ludo2025: «easy listening» del juego): 4 vueltas con variación (tema, tema adornado, improvisación motívica sobre el ritmo del tema, pregunta-respuesta) = 5:49 antes de repetirse.
3. Leitmotiv original sobre el cliché de línea (D–C#–C–B): la melodía repite su célula un tono abajo siguiendo esa voz → se tararea a la primera.
4. Karplus-Strong extendido (Jaffe-Smith): pasatodo para la afinación fraccionaria (±0,3 cents medidos), paso bajo de un polo en el bucle, ρ calculada para el t60, filtro peine de posición de pulsación y excitación filtrada por velocidad. En Web Audio un DelayNode en bucle no baja de 128 muestras: mejor precalcular buffers en JS (cada 3-4 semitonos) y transponer con playbackRate.
5. Rhodes FM (DX7 E.Piano): par cuerpo 1:1 con índice que decae + «tine» 14:1 de ~15 ms; índice según velocidad = ladrido al tocar fuerte. Campanas con razones no enteras y batidos; vibráfono aditivo 1 : 4 : 10 con trémolo de motor.
6. Pads: supersaw (sierras desafinadas ±12 cents abiertas en estéreo) por un paso bajo; la anchura viene de desafinar y repartir, no de subir volumen.
7. Platillos: decenas de modos inharmónicos (los graves duran más) + ruido; escobillas = ruido granular de cerdas con envolvente lenta.
8. Swing dependiente del tempo (Friberg & Sundström): a ~90 BPM el ride va cerca del tresillo (0,62-0,66) y el solista swinguea menos y se retrasa en las partes fuertes; contrabajo un pelín delante.
9. Reverb de convolución con IR generada (Moorer/reverbGen): ruido decorrelado L/R con caída exponencial, paso bajo que se cierra con el tiempo y paso alto para no embarrar graves.
10. Máster: wow/flutter de cinta (±3 y ±1 cents), saturación tanh suave, compresión de bus 2,2:1, limitador y techo duro (waveshaper) a -1,17 dBFS; volumen de música y efectos por buses separados.
11. Mezcla medida, no a oído: LUFS por capa en solo → niveles; LUFS por escena → ganancia de escena (±1 dB entre temas).
