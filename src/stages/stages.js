// 6 Continuous Manual Driving Stages + Live Driving Instructor

export const STAGES = [
  {
    id: 0,
    title: 'Saída de Ré na Calçada Descida',
    spawn: { x: 10.6, z: 0.0, yaw: -Math.PI / 2, gear: 'N', handbrake: true },
    beacon: { x: 1.8, z: 0.5, color: 0x22c55e },
    init(state, world) {
      state.crossedCurb = false;
      world.trafficLight1.setState('green');
      world.trafficLight2.setState('red');
    },
    update(car, state, world, dt) {
      if (car.onCurb) state.crossedCurb = true;

      // Dynamic instructor guidance
      if (car.handbrake) {
        return {
          step: '1. Solte o Freio de Mão (Espaço) mantendo o pé no Freio (S)',
          tip: 'A calçada é descida! Segure S (freio) antes de soltar o Espaço para o carro não descer sozinho.',
        };
      }
      if (car.gear !== 'R' && car.x > 4.2) {
        return {
          step: '2. Engate a Ré (R) no mouse',
          tip: 'Pise na Embreagem (Shift), segure o Botão Esquerdo do mouse e puxe para DIREITA + BAIXO (R).',
        };
      }
      if (car.onCurb) {
        return {
          step: '3. Pneu na guia! Controle na Meia-Embreagem!',
          tip: 'Solte Shift devagar até a zona verde PONTO e dê um leve toque no W para vencer a guia sem morrer!',
        };
      }
      if (car.x > 3.4) {
        return {
          step: '3. Desça de ré devagar até a pista',
          tip: 'Vá controlando no freio (S) e embreagem (Shift). Quando o pneu encostar na guia, use a meia-embreagem!',
        };
      }

      // Success: Car fully off the curb and onto the street (x <= 3.4) and controlled (< 12 km/h)
      if (car.x <= 3.4 && car.getSpeedKmh() < 12) {
        return {
          completed: true,
          summary: `Você venceu a guia da calçada descida de ré! Motor morreu ${car.stallsCount}x | Arranhões de câmbio: ${car.grindsCount}.`,
        };
      }

      return {
        step: '4. Reduza e controle o carro na pista',
        tip: 'Pise na Embreagem (Shift) e no Freio (S) para estabilizar o carro na rua!',
      };
    },
  },

  {
    id: 1,
    title: 'Primeira Saída e Alinhamento',
    spawn: { x: 2.2, z: 0.5, yaw: -Math.PI / 3, gear: 'N', handbrake: false },
    beacon: { x: 2.2, z: -38, color: 0x22c55e },
    init(state, world) {
      state.usedFirst = false;
      world.trafficLight1.setState('green');
    },
    update(car, state) {
      if (car.gear === '1') state.usedFirst = true;

      if (car.z <= -36 && state.usedFirst) {
        return {
          completed: true,
          summary: `Ótima saída em 1ª marcha e alinhamento na faixa! Morreu ${car.stallsCount}x.`,
        };
      }

      if (car.gear !== '1' && car.getSpeedKmh() < 10) {
        return {
          step: '1. Engate a 1ª marcha no mouse',
          tip: 'Pise na Embreagem (Shift), segure o Botão Esquerdo e leve o mouse para ESQUERDA + CIMA (1).',
        };
      }

      return {
        step: '2. Alinhe na faixa direita e avance até a marca verde',
        tip: 'Solte a embreagem suavemente na zona PONTO com um pouco de acelerador (W) e esterce com A/D.',
      };
    },
  },

  {
    id: 2,
    title: 'Parada no Semáforo Vermelho',
    spawn: { x: 2.2, z: -40, yaw: 0, gear: '1', handbrake: false },
    beacon: { x: 2.2, z: -83.5, color: 0xfacc15 },
    init(state, world) {
      state.lightPhase = 'approaching'; // approaching -> yellow -> red -> waiting -> green
      state.timer = 0;
      state.stoppedCleanly = false;
      state.putInNeutral = false;
      world.trafficLight1.setState('green');
    },
    update(car, state, world, dt) {
      // Trigger yellow then red as player approaches
      if (state.lightPhase === 'approaching' && car.z < -48) {
        state.lightPhase = 'yellow';
        state.timer = 1.6;
        world.trafficLight1.setState('yellow');
      } else if (state.lightPhase === 'yellow') {
        state.timer -= dt;
        if (state.timer <= 0) {
          state.lightPhase = 'red';
          world.trafficLight1.setState('red');
        }
      }

      // Check if player ran the red light!
      if ((state.lightPhase === 'red' || state.lightPhase === 'yellow') && car.z < -88.5) {
        return {
          step: '⚠️ Você passou a faixa no vermelho! Volte ou reinicie.',
          tip: 'Sempre pise no freio (S) e depois na embreagem (Shift) antes de parar na linha branca.',
        };
      }

      // Check if stopped before the crosswalk (-74 >= z >= -87.5)
      if (state.lightPhase === 'red') {
        const inStopZone = car.z <= -72 && car.z >= -87.8;
        if (inStopZone && car.getSpeedKmh() < 1.2) {
          state.stoppedCleanly = true;
          if (car.gear === 'N') {
            state.putInNeutral = true;
            state.timer += dt;
            if (state.timer >= 3.0) {
              state.lightPhase = 'green';
              world.trafficLight1.setState('green');
              world.setBeacon(2.2, -106, 0x22c55e, true);
            }
          }
        }
      }

      if (state.lightPhase === 'green') {
        if (car.z <= -104) {
          return {
            completed: true,
            summary: `Parada perfeita no semáforo, ponto morto e arrancada no verde! Morreu ${car.stallsCount}x.`,
          };
        }
        return {
          step: '4. Sinal VERDE! Engate 1ª e arranque suavemente',
          tip: 'Embreagem (Shift) → Mouse p/ 1ª → Solte Shift no PONTO + leve W e cruze o semáforo!',
        };
      }

      if (state.stoppedCleanly && !state.putInNeutral) {
        return {
          step: '2. Carro parado! Coloque em Neutro (N) para descansar a embreagem',
          tip: 'Com o botão esquerdo do mouse, traga a alavanca para o meio (N). O sinal vai abrir em breve!',
        };
      }

      if (state.putInNeutral) {
        const rem = Math.max(0, 3.0 - state.timer).toFixed(1);
        return {
          step: `3. Aguarde o sinal abrir (${rem}s)...`,
          tip: 'Mantenha o pé no freio (S) e prepare-se para pisar na embreagem e engatar 1ª!',
        };
      }

      return {
        step: '1. O semáforo vai fechar! Reduza e pare antes da faixa branca',
        tip: 'Freie (S) primeiro e aperte a Embreagem (Shift) antes do carro quase parar para não morrer!',
      };
    },
  },

  {
    id: 3,
    title: 'Troca de Marchas (1ª → 2ª → 3ª)',
    spawn: { x: 2.2, z: -106, yaw: 0, gear: '1', handbrake: false },
    beacon: { x: 2.2, z: -206, color: 0x38bdf8 },
    init(state, world) {
      state.reached2nd = false;
      state.reached3rd = false;
      world.trafficLight1.setState('green');
      world.trafficLight2.setState('red');
    },
    update(car, state) {
      const kmh = car.getSpeedKmh();
      if (car.gear === '2' && kmh > 14) state.reached2nd = true;
      if (car.gear === '3' && kmh > 26 && state.reached2nd) state.reached3rd = true;

      if (car.z <= -204 && state.reached3rd) {
        return {
          completed: true,
          summary: `Excelente sequência 1ª → 2ª → 3ª no mouse! Arranhões: ${car.grindsCount} | Morreu: ${car.stallsCount}x.`,
        };
      }

      if (!state.reached2nd) {
        if (car.rpm > 2800 || kmh > 18) {
          return {
            step: '1. Hora de passar para 2ª marcha!',
            tip: 'Solte o W, pise na Embreagem (Shift), puxe o mouse reto para BAIXO (2ª) e solte a embreagem!',
          };
        }
        return {
          step: '1. Acelere em 1ª marcha até ~20 km/h (3000 RPM)',
          tip: 'Mantenha aceleração firme (W) até o giro subir para trocar para a 2ª.',
        };
      }

      if (!state.reached3rd) {
        if (car.rpm > 2800 || kmh > 32) {
          return {
            step: '2. Hora de passar para 3ª marcha!',
            tip: 'Solte W, pise em Shift, suba p/ Neutro, vá p/ o MEIO e suba para 3ª!',
          };
        }
        return {
          step: '2. Boa 2ª! Agora acelere até ~35 km/h para engatar a 3ª',
          tip: 'Mantenha o carro na faixa direita e suba o giro até ~3000 RPM.',
        };
      }

      return {
        step: '3. Cruzeiro em 3ª marcha até o fim da reta!',
        tip: 'Mantenha ~40 km/h até passar a marca azul no fim da avenida.',
      };
    },
  },

  {
    id: 4,
    title: 'Controle na Ladeira (Subida)',
    spawn: { x: 2.2, z: -214, yaw: 0, gear: '2', handbrake: false },
    beacon: { x: 2.2, z: -252, color: 0xfacc15 },
    init(state, world) {
      state.stoppedOnHill = false;
      state.waitTimer = 0;
      state.green = false;
      state.stopZ = null;
      state.rolledBackTooFar = false;
      world.trafficLight2.setState('red');
    },
    update(car, state, world, dt) {
      const kmh = car.getSpeedKmh();

      if (!state.stoppedOnHill) {
        if (car.z <= -240 && car.z >= -256 && kmh < 1.2) {
          state.stoppedOnHill = true;
          state.stopZ = car.z;
          state.waitTimer = 2.5;
        } else if (car.z < -258) {
          return {
            step: '⚠️ Passou do sinal na ladeira! Reinicie a fase.',
            tip: 'Pare antes da faixa branca no meio da subida.',
          };
        } else {
          return {
            step: '1. Suba a ladeira e pare no semáforo vermelho',
            tip: 'Reduza para 1ª ou pise no Freio (S) + Embreagem (Shift) para parar na subida.',
          };
        }
      }

      if (!state.green) {
        state.waitTimer -= dt;
        if (state.waitTimer <= 0) {
          state.green = true;
          world.trafficLight2.setState('green');
          world.setBeacon(2.2, -290, 0x22c55e, true);
        }
        return {
          step: '2. Parado na subida! Puxe o Freio de Mão (Espaço) e engate 1ª',
          tip: 'Dica de ouro na ladeira: use Espaço (Freio de Mão) para o carro não voltar enquanto acha o ponto da embreagem!',
        };
      }

      // Check rollback
      if (state.stopZ !== null && car.z > state.stopZ + 1.5) {
        state.rolledBackTooFar = true;
      }

      if (car.z <= -288) {
        const extra = state.rolledBackTooFar
          ? ' (Atenção: o carro voltou um pouco na saída — tente usar o Freio de Mão!)'
          : ' Sem deixar voltar!';
        return {
          completed: true,
          summary: `Arrancada na ladeira concluída!${extra} Morreu ${car.stallsCount}x.`,
        };
      }

      if (car.handbrake) {
        return {
          step: '3. Sinal VERDE! Ache o PONTO da embreagem + acelere (W), depois solte Espaço',
          tip: 'Em 1ª: dê um pouco de W (~2000 RPM), solte Shift até o verde PONTO (sentir força) e aperte Espaço!',
        };
      }

      return {
        step: '3. Suba firme até o topo da ladeira!',
        tip: 'Mantenha aceleração constante em 1ª ou 2ª até passar a marca verde no topo.',
      };
    },
  },

  {
    id: 5,
    title: 'Lombada e Estacionamento Final',
    spawn: { x: 2.2, z: -294, yaw: 0, gear: '2', handbrake: false },
    beacon: { x: 2.3, z: -352, color: 0x38bdf8 },
    init(state, world) {
      state.crossedLombada = false;
      world.trafficLight2.setState('green');
    },
    update(car, state) {
      if (car.z < -323) state.crossedLombada = true;

      const inBay =
        Math.abs(car.x - 2.3) < 1.35 &&
        Math.abs(car.z - -352) < 2.8;

      if (inBay && car.getSpeedKmh() < 0.8 && car.gear === 'N' && car.handbrake) {
        const lombadaNote =
          car.lombadaMaxSpeed > 22
            ? ` Passou rápido na lombada (${Math.round(car.lombadaMaxSpeed)} km/h).`
            : ` Passou suave na lombada (${Math.round(car.lombadaMaxSpeed)} km/h)!`;
        return {
          completed: true,
          summary: `Parabéns! Você completou todo o circuito manual!${lombadaNote}`,
        };
      }

      if (!state.crossedLombada) {
        return {
          step: '1. Lombada à frente! Reduza para ≤ 18 km/h em 2ª marcha',
          tip: 'Freie (S) antes da faixa amarela, passe devagar pela lombada e siga até a vaga azul.',
        };
      }

      if (inBay) {
        return {
          step: '3. Na vaga! Pare, coloque em Neutro (N) e puxe o Freio de Mão (Espaço)',
          tip: 'Freie até 0 km/h, traga o mouse para o meio (N) e aperte Espaço para finalizar!',
        };
      }

      return {
        step: '2. Estacione dentro da vaga azul à frente',
        tip: 'Aproxime devagar em 1ª ou 2ª, pise na embreagem (Shift) + freio (S) para parar dentro do retângulo.',
      };
    },
  },
];
