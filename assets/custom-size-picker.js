if (!customElements.get('custom-size-picker')) {
  customElements.define(
    'custom-size-picker',
    class CustomSizePicker extends HTMLElement {
      connectedCallback() {
        this.section = this.closest('[id^="MainProduct-"]');
        if (!this.section) return;

        this.sectionId = this.dataset.sectionId;
        this.productUrl = this.dataset.url;
        this.optionIndices = JSON.parse(this.dataset.optionIndices || '[0,1,2]');

        this.variantRadios = this.section.querySelector('variant-radios');
        this.variantSelects = this.section.querySelector('variant-selects');
        this.variantRoot = this.variantRadios || this.variantSelects;
        if (!this.variantRoot) return;

        try {
          this.variantData = JSON.parse(this.variantRoot.querySelector('script[type="application/json"]').textContent);
        } catch (e) {
          console.warn('custom-size-picker: invalid variant JSON', e);
          return;
        }

        const optionCount = this.variantData[0]?.options?.length || 0;
        if (!optionCount) return;

        this.valueGrids = this.optionIndices.map((optIdx) => {
          const raw = [...new Set(this.variantData.map((v) => v.options[optIdx]).filter(Boolean))];
          return raw.sort((a, b) => this.sortOptionValues(a, b));
        });

        this.hideBuiltInDimensionControls();

        const initial = this.getVariantById(this.getCurrentVariantId());
        this.sliderIndices = this.optionIndices.map((optIdx, slot) => {
          const val = initial?.options[optIdx];
          const grid = this.valueGrids[slot];
          const idx = grid.indexOf(val);
          return idx >= 0 ? idx : 0;
        });

        this.bindSliders();
        this.applySelection({ dispatchVariantChange: true });
      }

      sortOptionValues(a, b) {
        const na = parseFloat(String(a).replace(/[^\d.-]/g, ''));
        const nb = parseFloat(String(b).replace(/[^\d.-]/g, ''));
        if (!Number.isNaN(na) && !Number.isNaN(nb) && na !== nb) return na - nb;
        return String(a).localeCompare(String(b), undefined, { numeric: true });
      }

      getCurrentVariantId() {
        const input =
          this.section.querySelector(`#product-form-${this.sectionId} input[name="id"]`) ||
          this.section.querySelector('product-form input[name="id"]');
        return input ? input.value : null;
      }

      getVariantById(id) {
        return this.variantData.find((v) => String(v.id) === String(id)) || this.variantData[0];
      }

      hideBuiltInDimensionControls() {
        this.optionIndices.forEach((optIdx) => {
          if (this.variantRadios) {
            const fieldsets = this.variantRadios.querySelectorAll('fieldset');
            const fs = fieldsets[optIdx];
            if (fs) fs.classList.add('custom-size-picker--hide-native');
          }
          if (this.variantSelects) {
            const inputs = this.variantSelects.querySelectorAll('.product-form__input');
            const row = inputs[optIdx];
            if (row) row.classList.add('custom-size-picker--hide-native');
          }
        });
      }

      getOptionsFromSliders() {
        const optionCount = this.variantData[0].options.length;
        const selected = new Array(optionCount);

        for (let i = 0; i < optionCount; i++) {
          const slot = this.optionIndices.indexOf(i);
          if (slot >= 0) {
            const grid = this.valueGrids[slot];
            const idx = Math.min(this.sliderIndices[slot], grid.length - 1);
            selected[i] = grid[idx];
          } else {
            selected[i] = this.readNativeOptionValue(i);
          }
        }
        return selected;
      }

      readNativeOptionValue(optionIndex) {
        if (this.variantRadios) {
          const fieldsets = this.variantRadios.querySelectorAll('fieldset');
          const fs = fieldsets[optionIndex];
          const checked = fs?.querySelector('input:checked');
          return checked ? checked.value : '';
        }
        if (this.variantSelects) {
          const selects = this.variantSelects.querySelectorAll('select');
          const sel = selects[optionIndex];
          return sel ? sel.value : '';
        }
        return '';
      }

      findVariantForOptions(options) {
        return this.variantData.find((variant) =>
          variant.options.every((opt, idx) => opt === options[idx])
        );
      }

      bindSliders() {
        const ranges = this.querySelectorAll('.custom-size-picker__range');
        const outputs = this.querySelectorAll('.custom-size-picker__value');

        ranges.forEach((range, slot) => {
          const grid = this.valueGrids[slot];
          range.max = String(Math.max(0, grid.length - 1));
          range.value = String(this.sliderIndices[slot]);
          outputs[slot].textContent = grid[this.sliderIndices[slot]];

          range.addEventListener('input', () => {
            this.sliderIndices[slot] = parseInt(range.value, 10) || 0;
            outputs[slot].textContent = grid[this.sliderIndices[slot]];
            this.applySelection({ dispatchVariantChange: true });
          });
        });
      }

      applySelection({ dispatchVariantChange }) {
        const options = this.getOptionsFromSliders();
        const variant = this.findVariantForOptions(options);

        if (!variant) {
          this.setUnavailable();
          return;
        }

        this.sliderIndices = this.optionIndices.map((optIdx, slot) => {
          const val = variant.options[optIdx];
          const grid = this.valueGrids[slot];
          const idx = grid.indexOf(val);
          return idx >= 0 ? idx : 0;
        });

        this.syncNativeControls(variant);
        this.updateVariantInputs(variant.id);

        if (dispatchVariantChange) {
          this.renderProductInfo(variant);
        }
      }

      syncNativeControls(variant) {
        this.optionIndices.forEach((optIdx) => {
          const value = variant.options[optIdx];
          if (this.variantRadios) {
            const fieldsets = this.variantRadios.querySelectorAll('fieldset');
            const fs = fieldsets[optIdx];
            const input = fs ? [...fs.querySelectorAll('input[type="radio"]')].find((el) => el.value === value) : null;
            if (input && !input.checked) {
              input.checked = true;
            }
          }
          if (this.variantSelects) {
            const selects = this.variantSelects.querySelectorAll('select');
            const sel = selects[optIdx];
            if (sel && sel.value !== value) sel.value = value;
          }
        });
      }

      updateVariantInputs(variantId) {
        this.section
          .querySelectorAll(`#product-form-${this.sectionId}, #product-form-installment-${this.sectionId}`)
          .forEach((form) => {
            const input = form.querySelector('input[name="id"]');
            if (input) {
              input.value = variantId;
              input.dispatchEvent(new Event('change', { bubbles: true }));
            }
          });
      }

      updatePickupAvailability(variant) {
        const pickUpAvailability = document.querySelector('pickup-availability');
        if (!pickUpAvailability) return;
        if (variant.available) {
          pickUpAvailability.fetchAvailability(variant.id);
        } else {
          pickUpAvailability.removeAttribute('available');
          pickUpAvailability.innerHTML = '';
        }
      }

      renderProductInfo(variant) {
        const requestedVariantId = variant.id;
        fetch(`${this.productUrl}?variant=${requestedVariantId}&section_id=${this.sectionId}`)
          .then((response) => response.text())
          .then((responseText) => {
            if (!this.isConnected) return;

            const html = new DOMParser().parseFromString(responseText, 'text/html');
            const destination = document.getElementById(`price-${this.sectionId}`);
            const source = html.getElementById(`price-${this.sectionId}`);
            const skuSource = html.getElementById(`Sku-${this.sectionId}`);
            const skuDestination = document.getElementById(`Sku-${this.sectionId}`);
            const inventorySource = html.getElementById(`Inventory-${this.sectionId}`);
            const inventoryDestination = document.getElementById(`Inventory-${this.sectionId}`);

            if (source && destination) destination.innerHTML = source.innerHTML;
            if (inventorySource && inventoryDestination) inventoryDestination.innerHTML = inventorySource.innerHTML;
            if (skuSource && skuDestination) {
              skuDestination.innerHTML = skuSource.innerHTML;
              skuDestination.classList.toggle('visibility-hidden', skuSource.classList.contains('visibility-hidden'));
            }

            const price = document.getElementById(`price-${this.sectionId}`);
            if (price) price.classList.remove('visibility-hidden');

            if (inventoryDestination)
              inventoryDestination.classList.toggle('visibility-hidden', inventorySource.innerText === '');

            const addButtonUpdated = html.getElementById(`ProductSubmitButton-${this.sectionId}`);
            this.toggleAddButton(
              addButtonUpdated ? addButtonUpdated.hasAttribute('disabled') : true,
              window.variantStrings.soldOut
            );

            this.updatePickupAvailability(variant);

            publish(PUB_SUB_EVENTS.variantChange, {
              data: {
                sectionId: this.sectionId,
                html,
                variant,
              },
            });
          })
          .catch((e) => console.error(e));
      }

      toggleAddButton(disable, text) {
        const productForm = document.getElementById(`product-form-${this.sectionId}`);
        if (!productForm) return;
        const addButton = productForm.querySelector('[name="add"]');
        const addButtonText = productForm.querySelector('[name="add"] > span');
        if (!addButton) return;

        if (disable) {
          addButton.setAttribute('disabled', 'disabled');
          if (text) addButtonText.textContent = text;
        } else {
          addButton.removeAttribute('disabled');
          addButtonText.textContent = window.variantStrings.addToCart;
        }
      }

      setUnavailable() {
        this.toggleAddButton(true, window.variantStrings.unavailable);
        const price = document.getElementById(`price-${this.sectionId}`);
        if (price) price.classList.add('visibility-hidden');
      }
    }
  );
}
