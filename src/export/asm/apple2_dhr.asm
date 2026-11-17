    processor 6502
    seg Code
    org $803	; start of program
Start:
    sta $c00d	; 80 columns (double hi-res needs it)
    sta $c005	; write to aux RAM
    lda #$00	; copy the aux page from $4000 down to aux $2000
    sta $00
    lda #$40
    sta $01
    lda #$00
    sta $02
    lda #$20
    sta $03
    ldx #$20	; 32 pages
    ldy #$00
Copy:
    lda ($00),y
    sta ($02),y
    iny
    bne Copy
    inc $01
    inc $03
    dex
    bne Copy
    sta $c004	; back to writing main RAM
    sta $c050	; set graphics
    sta $c052	; no mixed mode
    sta $c054	; page 1
    sta $c057	; set hires (with 80 columns = double hi-res)
    sta $c05e	; AN3 off: double hi-res
Loop:
    jmp Loop	; infinite loop

    org $2000	; hires page 1 (main), followed by the page copied into aux RAM
    incbin "$DATAFILE"
